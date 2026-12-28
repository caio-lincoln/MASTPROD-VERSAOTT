import "server-only"
import { SignedXml } from "xml-crypto"
import { query, queryOne } from "@/lib/server/db"
import { HttpError } from "@/lib/server/access"
import { aplicarResultadoNoAlvo } from "./exclusao"
import { ESOCIAL_COMM_PACKAGE } from "../config"
import { decryptCertificateSecret } from "../certificates/secret"
import { loadPfx } from "../certificates/pfx"
import { ROTULO_FORMA, certificadoServeParaForma, type FormaTransmissao } from "../certificates/forma"
import { sendSoapRequest } from "../transmission/soap-client"
import { ambienteAtual, empregadorIde, loteGroupFor } from "../events/common"
import type {
  ESocialConsultResponse,
  ESocialOccurrence,
  ESocialTransmissionResponse,
} from "../transmission/contract"

const ENDPOINTS = {
  production: {
    envio: "https://webservices.envio.esocial.gov.br/servicos/empregador/enviarloteeventos/WsEnviarLoteEventos.svc",
    consulta: "https://webservices.consulta.esocial.gov.br/servicos/empregador/consultarloteeventos/WsConsultarLoteEventos.svc",
  },
  homologation: {
    envio: "https://webservices.producaorestrita.esocial.gov.br/servicos/empregador/enviarloteeventos/WsEnviarLoteEventos.svc",
    consulta: "https://webservices.producaorestrita.esocial.gov.br/servicos/empregador/consultarloteeventos/WsConsultarLoteEventos.svc",
  },
} as const

const CONSULTA_SOAP_ACTION =
  "http://www.esocial.gov.br/servicos/empregador/lote/eventos/envio/consulta/retornoProcessamento/v1_1_0/ServicoConsultarLoteEventos/ConsultarLoteEventos"

// ---------------------------------------------------------------------------
// XML helpers
// ---------------------------------------------------------------------------

function compactXml(xml: string): string {
  return xml
    .replace(/^\s*<\?xml[^>]*\?>\s*/i, "")
    .replace(/>\s+</g, "><")
    .trim()
}

function syncTpAmb(xml: string, tpAmb: string): string {
  return xml.replace(/<tpAmb>\s*\d+\s*<\/tpAmb>/, `<tpAmb>${tpAmb}</tpAmb>`)
}

export function signEventXml(xml: string, certPem: string, privateKeyPem: string): string {
  // A assinatura referencia o elemento do evento (URI="" = documento inteiro) e fica dentro de <eSocial>
  const rootXpath = "/*[local-name()='eSocial']"
  const signer = new SignedXml({
    privateKey: privateKeyPem,
    publicCert: certPem,
    signatureAlgorithm: "http://www.w3.org/2001/04/xmldsig-more#rsa-sha256",
    canonicalizationAlgorithm: "http://www.w3.org/TR/2001/REC-xml-c14n-20010315",
  })
  signer.addReference({
    xpath: rootXpath,
    uri: "",
    isEmptyUri: true,
    digestAlgorithm: "http://www.w3.org/2001/04/xmlenc#sha256",
    transforms: [
      "http://www.w3.org/2000/09/xmldsig#enveloped-signature",
      "http://www.w3.org/TR/2001/REC-xml-c14n-20010315",
    ],
  })
  signer.computeSignature(xml, { location: { reference: rootXpath, action: "append" } })
  return signer.getSignedXml()
}

function buildLoteXml(params: {
  signedEventXml: string
  eventId: string
  grupo: string
  empregador: { tpInsc: string; nrInsc: string }
  transmissor: { tpInsc: string; nrInsc: string }
}): string {
  const { signedEventXml, eventId, grupo, empregador, transmissor } = params
  return (
    `<eSocial xmlns="${ESOCIAL_COMM_PACKAGE.namespaces.envioLoteEventos}">` +
    `<envioLoteEventos grupo="${grupo}">` +
    `<ideEmpregador><tpInsc>${empregador.tpInsc}</tpInsc><nrInsc>${empregador.nrInsc}</nrInsc></ideEmpregador>` +
    `<ideTransmissor><tpInsc>${transmissor.tpInsc}</tpInsc><nrInsc>${transmissor.nrInsc}</nrInsc></ideTransmissor>` +
    `<eventos><evento Id="${eventId}">${compactXml(signedEventXml)}</evento></eventos>` +
    `</envioLoteEventos></eSocial>`
  )
}

function soapEnvelope(operation: string, wrapper: string, ns: string, body: string): string {
  return (
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:v1="${ns}">` +
    `<soap:Header/><soap:Body><v1:${operation}><v1:${wrapper}>${body}</v1:${wrapper}></v1:${operation}></soap:Body>` +
    `</soap:Envelope>`
  )
}

function firstTag(xml: string, tagName: string): string | null {
  const match = new RegExp(`<(?:\\w+:)?${tagName}[^>]*>([\\s\\S]*?)<\\/(?:\\w+:)?${tagName}>`, "i").exec(xml)
  return match ? match[1].trim() : null
}

function allBlocks(xml: string, tagName: string): string[] {
  const re = new RegExp(`<(?:\\w+:)?${tagName}[^>]*>([\\s\\S]*?)<\\/(?:\\w+:)?${tagName}>`, "gi")
  return [...xml.matchAll(re)].map((m) => m[1])
}

function parseOccurrences(xml: string): ESocialOccurrence[] {
  return allBlocks(xml, "ocorrencia")
    .map((block) => ({
      codigo: firstTag(block, "codigo") ?? "",
      descricao: firstTag(block, "descricao") ?? "",
      tipo: firstTag(block, "tipo") ?? "",
      localizacao: firstTag(block, "localizacao") ?? undefined,
    }))
    .filter((o) => o.codigo || o.descricao)
}

function describeOccurrences(base: string, ocorrencias: ESocialOccurrence[]): string {
  if (!ocorrencias.length) return base
  const lines = ocorrencias.map((o) => `[${o.codigo}] ${o.descricao}${o.localizacao ? ` (${o.localizacao})` : ""}`)
  return `${base}\n${lines.join("\n")}`
}

// ---------------------------------------------------------------------------
// Certificado
// ---------------------------------------------------------------------------

/**
 * Certificado a usar para a empresa, conforme a forma de transmissão escolhida:
 * - "proprio": só certificados cujo titular é a própria empresa;
 * - "procuracao": só certificados de outro titular (o procurador);
 * - não escolhida: qualquer certificado vinculado (comportamento anterior).
 * Dentre eles: o explícito (escolhido na tela; precisa servir), o preferido (o do envio
 * anterior, se ainda servir e estiver vigente), o padrão vigente ou o de validade mais longa.
 * O certificado cadastrado continua ativo até a data de validade, sem pedir a senha de novo.
 */
export async function certificadoAtivo(
  empresaId: string,
  opcoes: { explicito?: string | null; preferido?: string | null; ignorarForma?: boolean } = {}
): Promise<{ id: string; forma: FormaTransmissao | null; cnpj: string }> {
  const empresa = await queryOne<{ cnpj: string; esocial_forma_transmissao: FormaTransmissao | null }>(
    "SELECT cnpj, esocial_forma_transmissao FROM empresas WHERE id = $1",
    [empresaId]
  )
  if (!empresa) throw new HttpError(404, "Empresa não encontrada.")
  const forma = opcoes.ignorarForma ? null : empresa.esocial_forma_transmissao
  const todos = await query<{ id: string; valid_to: string | null; is_default: boolean; titular_documento: string | null }>(
    `SELECT c.id, c.valid_to, cc.is_default, c.titular_documento
       FROM company_certificates cc JOIN certificates c ON c.id = cc.certificate_id
      WHERE cc.company_id = $1 AND c.pfx_base64_encrypted IS NOT NULL
      ORDER BY cc.is_default DESC, c.valid_to DESC NULLS LAST`,
    [empresaId]
  )
  const rows = todos.filter((r) => certificadoServeParaForma(forma, r.titular_documento, empresa.cnpj))
  if (!rows.length) {
    if (forma === "procuracao") {
      throw new HttpError(400, "A empresa envia por procuração eletrônica, mas não tem certificado de procurador vinculado. Vincule-o em Configurações.")
    }
    if (forma === "proprio") {
      throw new HttpError(400, "A empresa envia com o certificado do próprio órgão, mas não tem um certificado em nome dela. Cadastre-o em Configurações ou mude a forma para procuração eletrônica.")
    }
    throw new HttpError(400, "A empresa não tem certificado digital cadastrado. Cadastre o .pfx/.p12 em Configurações.")
  }
  const agora = Date.now()
  const vigente = (r: { valid_to: string | null }) => !r.valid_to || new Date(r.valid_to).getTime() > agora
  const resultado = (id: string) => ({ id, forma, cnpj: empresa.cnpj })

  if (opcoes.explicito) {
    const escolhido = rows.find((r) => r.id === opcoes.explicito)
    if (!escolhido) {
      if (todos.some((r) => r.id === opcoes.explicito)) {
        throw new HttpError(400, `Este certificado não serve para a forma escolhida pela empresa (${ROTULO_FORMA[forma!].toLowerCase()}).`)
      }
      throw new HttpError(403, "Certificado não pertence a esta empresa.")
    }
    if (vigente(escolhido)) return resultado(escolhido.id)
  }
  const preferido = opcoes.preferido ? rows.find((r) => r.id === opcoes.preferido) : undefined
  if (preferido && vigente(preferido)) return resultado(preferido.id)
  const escolhido = rows.find(vigente)
  if (!escolhido) {
    const venc = rows[0].valid_to ? new Date(rows[0].valid_to).toLocaleDateString("pt-BR") : "-"
    throw new HttpError(400, `O certificado digital da empresa venceu em ${venc}. Cadastre o novo em Configurações.`)
  }
  return resultado(escolhido.id)
}

/**
 * ideTransmissor do lote: o titular do certificado (e-CNPJ: 14 dígitos; e-CPF: 11).
 * Certificado próprio: é a empresa. Procuração: é o procurador, e a empresa vai em ideEmpregador.
 */
export function montarTransmissor(
  forma: FormaTransmissao | null,
  documentoCertificado: string | null,
  documentoEmpregador: string
): { tpInsc: string; nrInsc: string } {
  if (forma === "procuracao" && !documentoCertificado) {
    throw new HttpError(400, "Não foi possível ler o CPF/CNPJ do procurador no certificado. Recadastre o certificado do procurador.")
  }
  const doc = documentoCertificado ?? documentoEmpregador
  return { tpInsc: doc.length === 11 ? "2" : "1", nrInsc: doc }
}

export async function loadEventCertificate(certificateId: string) {
  const row = await queryOne<{ pfx_base64_encrypted: string | null }>(
    "SELECT pfx_base64_encrypted FROM certificates WHERE id = $1",
    [certificateId]
  )
  if (!row) throw new HttpError(404, "Certificado digital não encontrado.")
  if (!row.pfx_base64_encrypted) {
    throw new HttpError(400, "Certificado sem material criptográfico. Recadastre o .pfx informando a senha.")
  }
  const secret = decryptCertificateSecret(row.pfx_base64_encrypted)
  return { secret, material: loadPfx(secret) }
}

// ---------------------------------------------------------------------------
// Envio
// ---------------------------------------------------------------------------

/**
 * Monta o lote assinado do evento sem enviar nada: escolhe o certificado pela forma de
 * transmissão da empresa e define ideEmpregador (a empresa) e ideTransmissor (o titular).
 */
export async function prepararLoteDoEvento(eventId: string, certificateId?: string | null) {
  const ev = await queryOne(
    `SELECT ev.id, ev.tipo_evento, ev.xml_envio, ev.status, ev.certificate_id, ev.empresa_id,
            e.cnpj, e.natureza_juridica
       FROM esocial_eventos ev JOIN empresas e ON e.id = ev.empresa_id
      WHERE ev.id = $1`,
    [eventId]
  )
  if (!ev) throw new HttpError(404, "Evento eSocial não encontrado.")
  if (!ev.xml_envio?.includes("<eSocial")) throw new HttpError(400, "Evento sem XML gerado.")
  if (ev.status === "enviado" || ev.status === "processado") {
    throw new HttpError(409, "Evento já enviado. Consulte o processamento ou gere uma retificação.")
  }

  // Certificado: o escolhido na tela, ou o ativo da empresa conforme a forma de transmissão
  // (certificado próprio ou de procurador), cadastrado uma vez e válido até vencer
  const ativo = await certificadoAtivo(ev.empresa_id, { explicito: certificateId, preferido: ev.certificate_id })
  const certId = ativo.id

  const { secret, material } = await loadEventCertificate(certId)
  const { tpAmb, environment } = ambienteAtual()
  const endpoint = ENDPOINTS[environment].envio

  if (!certificadoServeParaForma(ativo.forma, material.info.documento, ev.cnpj)) {
    throw new HttpError(400, `O certificado vinculado não serve para a forma escolhida pela empresa (${ROTULO_FORMA[ativo.forma!].toLowerCase()}). Ajuste em Configurações.`)
  }

  const empregador = empregadorIde(ev.cnpj, ev.natureza_juridica)
  const transmissor = montarTransmissor(ativo.forma, material.info.documento, empregador.documento)

  const eventXml = syncTpAmb(compactXml(ev.xml_envio), tpAmb)
  const xmlEventId = eventXml.match(/\sId="([^"]+)"/)?.[1]
  if (!xmlEventId) throw new HttpError(400, "Id do evento não encontrado no XML.")

  const signed = signEventXml(eventXml, material.certPem, material.privateKeyPem)
  const lote = buildLoteXml({
    signedEventXml: signed,
    eventId: xmlEventId,
    grupo: loteGroupFor(ev.tipo_evento),
    empregador,
    transmissor,
  })
  const envelope = soapEnvelope(
    "EnviarLoteEventos",
    "loteEventos",
    ESOCIAL_COMM_PACKAGE.wsdl.enviarLoteEventos.targetNamespace,
    lote
  )
  return { ev, certId, forma: ativo.forma, secret, material, environment, endpoint, empregador, transmissor, lote, envelope }
}

export async function transmitEventById(eventId: string, certificateId?: string | null): Promise<ESocialTransmissionResponse> {
  const { ev, certId, secret, material, environment, endpoint, envelope } = await prepararLoteDoEvento(eventId, certificateId)

  await query(
    `INSERT INTO esocial_logs (event_id, event_type, environment, endpoint, cert_subject, cert_issuer,
                               cert_valid_from, cert_valid_to, comm_package_version)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
      eventId,
      ev.tipo_evento,
      environment,
      endpoint,
      material.info.subject,
      material.info.issuer,
      material.info.validFrom,
      material.info.validTo,
      ESOCIAL_COMM_PACKAGE.communicationPackageVersion,
    ]
  )
  await query("UPDATE esocial_eventos SET certificate_id = $1, status = 'processando' WHERE id = $2", [certId, eventId])

  let responseText: string
  try {
    responseText = await sendSoapRequest(endpoint, ESOCIAL_COMM_PACKAGE.wsdl.enviarLoteEventos.soapAction, envelope, {
      pfx: Buffer.from(secret.pfxBase64, "base64"),
      passphrase: secret.password,
    })
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Falha de comunicação com o eSocial"
    await query("UPDATE esocial_eventos SET status = 'erro', mensagem_erro = $1 WHERE id = $2", [msg, eventId])
    throw new HttpError(502, msg)
  }

  const result = parseEnvioResponse(responseText)
  if (result.status === "enviado") {
    await query(
      "UPDATE esocial_eventos SET status = 'enviado', protocolo = $1, xml_retorno = $2, mensagem_erro = NULL WHERE id = $3",
      [result.protocolo, responseText, eventId]
    )
  } else {
    await query("UPDATE esocial_eventos SET status = 'erro', mensagem_erro = $1, xml_retorno = $2 WHERE id = $3", [
      result.mensagem,
      responseText,
      eventId,
    ])
  }
  return result
}

function parseEnvioResponse(soapXml: string): ESocialTransmissionResponse {
  const cdResposta = firstTag(soapXml, "cdResposta")
  const descResposta = firstTag(soapXml, "descResposta") ?? ""
  if (!cdResposta) {
    const fault = firstTag(soapXml, "faultstring")
    return {
      status: "rejeitado",
      codigo: fault ? "SOAP_FAULT" : "RETORNO_INVALIDO",
      mensagem: fault ? `Erro SOAP no eSocial: ${fault}` : `Retorno inválido do eSocial: ${soapXml.slice(0, 500)}`,
    }
  }
  const ocorrencias = parseOccurrences(soapXml)
  // 201 = lote recebido com sucesso (processamento assíncrono)
  if (cdResposta === "201") {
    return {
      status: "enviado",
      protocolo: firstTag(soapXml, "protocoloEnvio") ?? "",
      recibo: "",
      codigo: cdResposta,
      mensagem: descResposta,
      ocorrencias,
    }
  }
  return { status: "rejeitado", codigo: cdResposta, mensagem: describeOccurrences(descResposta, ocorrencias), ocorrencias }
}

// ---------------------------------------------------------------------------
// Consulta do processamento
// ---------------------------------------------------------------------------

export type ConsultResult =
  | ESocialConsultResponse
  | { status: "aguardando"; protocolo: string; codigo: string; mensagem: string }

export async function consultEventById(eventId: string): Promise<ConsultResult> {
  const ev = await queryOne("SELECT id, empresa_id, protocolo, certificate_id FROM esocial_eventos WHERE id = $1", [eventId])
  if (!ev) throw new HttpError(404, "Evento eSocial não encontrado.")
  if (!ev.protocolo) throw new HttpError(400, "Evento ainda não tem protocolo de envio.")

  // A consulta usa o certificado do envio enquanto vigente; depois, o ativo da empresa
  // (a forma pode ter mudado depois do envio: a consulta não depende dela)
  const { id: certConsulta } = await certificadoAtivo(ev.empresa_id, { preferido: ev.certificate_id, ignorarForma: true })
  const { secret } = await loadEventCertificate(certConsulta)
  const { environment } = ambienteAtual()
  const body =
    `<eSocial xmlns="http://www.esocial.gov.br/schema/lote/eventos/envio/consulta/retornoProcessamento/v1_0_0">` +
    `<consultaLoteEventos><protocoloEnvio>${ev.protocolo}</protocoloEnvio></consultaLoteEventos></eSocial>`
  const envelope = soapEnvelope(
    "ConsultarLoteEventos",
    "consulta",
    "http://www.esocial.gov.br/servicos/empregador/lote/eventos/envio/consulta/retornoProcessamento/v1_1_0",
    body
  )

  let responseText: string
  try {
    responseText = await sendSoapRequest(ENDPOINTS[environment].consulta, CONSULTA_SOAP_ACTION, envelope, {
      pfx: Buffer.from(secret.pfxBase64, "base64"),
      passphrase: secret.password,
    })
  } catch (err) {
    throw new HttpError(502, err instanceof Error ? err.message : "Falha de comunicação com o eSocial")
  }

  const cdLote = firstTag(responseText, "cdResposta")
  const descLote = firstTag(responseText, "descResposta") ?? ""
  if (!cdLote) {
    const fault = firstTag(responseText, "faultstring")
    throw new HttpError(502, fault ? `Erro SOAP no eSocial: ${fault}` : "Retorno inválido do eSocial na consulta.")
  }

  // 101 = lote aguardando processamento
  if (cdLote === "101") {
    return { status: "aguardando", protocolo: ev.protocolo, codigo: cdLote, mensagem: descLote }
  }

  // Resultado do evento: retornoEvento/processamento (201/202 = sucesso, com recibo)
  const retornoEvento = allBlocks(responseText, "retornoEvento")[0] ?? responseText
  const processamento = allBlocks(retornoEvento, "processamento")[0] ?? retornoEvento
  const cdEvento = firstTag(processamento, "cdResposta") ?? cdLote
  const descEvento = firstTag(processamento, "descResposta") ?? descLote
  const recibo = firstTag(retornoEvento, "nrRecibo")
  const ocorrencias = parseOccurrences(processamento)

  if ((cdEvento === "201" || cdEvento === "202") && recibo) {
    await query(
      "UPDATE esocial_eventos SET status = 'processado', recibo = $1, mensagem_erro = NULL, xml_retorno = $2 WHERE id = $3",
      [recibo, responseText, eventId]
    )
    // Exclusão (S-3000) ou retificação aceita: o evento original deixa de valer
    await aplicarResultadoNoAlvo(eventId)
    return { status: "processado", protocolo: ev.protocolo, recibo, codigo: cdEvento, mensagem: descEvento }
  }

  const mensagem = describeOccurrences(descEvento || descLote, ocorrencias)
  await query("UPDATE esocial_eventos SET status = 'rejeitado', mensagem_erro = $1, xml_retorno = $2 WHERE id = $3", [
    mensagem,
    responseText,
    eventId,
  ])
  return { status: "rejeitado", codigo: cdEvento, mensagem }
}
