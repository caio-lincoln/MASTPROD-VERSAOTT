import "server-only"
import { randomUUID } from "node:crypto"
import { query, queryOne, withTransaction } from "@/lib/server/db"
import { HttpError } from "@/lib/server/access"
import { ambienteAtual, empregadorIde } from "../events/common"
import { sendSoapRequest } from "../transmission/soap-client"
import { importarEsocial, type ResultadoImportacao } from "./importer"
import { certificadoAtivo, loadEventCertificate, signEventXml } from "./transmission"
import {
  LIMITE_DIARIO,
  bloqueadoPeloCalendario,
  consultaOk,
  consultaTrabalhador,
  downloadPorId,
  janelaDaConsulta,
  lerRetornoConsulta,
  lerRetornoDownload,
  mensagemDoRetorno,
  tipoDoEvento,
  type AmbienteEsocial,
  type ChamadaSoap,
} from "../download/protocolo"

/**
 * Busca de eventos já recebidos pelo eSocial ("download cirúrgico"): consulta os
 * identificadores e baixa os eventos, respeitando as regras do eSocial por empregador
 * (10 acessos por dia somando os dois serviços, nada nos dias 1 a 7, um acesso por vez).
 * Cada acesso vira uma linha em esocial_downloads, que é também o contador da cota.
 */

/** Envio SOAP; trocado nos testes para nunca chamar o eSocial de verdade. */
export type EnviarSoap = (url: string, soapAction: string, envelope: string, cert: { pfx: Buffer; passphrase: string }) => Promise<string>

const enviarPadrao: EnviarSoap = (url, soapAction, envelope, cert) => sendSoapRequest(url, soapAction, envelope, cert)

const MINUTOS_TRAVADO = 10

export interface SituacaoCota {
  ambiente: AmbienteEsocial
  empregador: string
  usadosHoje: number
  limite: number
  restantes: number
  bloqueadoCalendario: boolean
  emAndamento: boolean
}

async function empregadorDaEmpresa(empresaId: string) {
  const empresa = await queryOne<{ cnpj: string; natureza_juridica: string | null }>(
    "SELECT cnpj, natureza_juridica FROM empresas WHERE id = $1",
    [empresaId]
  )
  if (!empresa) throw new HttpError(404, "Empresa não encontrada.")
  let ide
  try {
    ide = empregadorIde(empresa.cnpj, empresa.natureza_juridica)
  } catch {
    throw new HttpError(400, "CNPJ/CPF da empresa inválido para consultar o eSocial.")
  }
  return { tpInsc: ide.tpInsc, nrInsc: ide.nrInsc }
}

const filtroDoDia = `ambiente = $1 AND empregador_nr_insc = $2
  AND (created_at AT TIME ZONE 'America/Sao_Paulo')::date = (now() AT TIME ZONE 'America/Sao_Paulo')::date`

/** Acessos usados hoje pelo empregador da empresa (filiais da mesma raiz somam juntas). */
export async function situacaoDaCota(empresaId: string, agora = new Date()): Promise<SituacaoCota> {
  const { environment: ambiente } = ambienteAtual()
  const { nrInsc } = await empregadorDaEmpresa(empresaId)
  const [linha] = await query<{ usados: number; andamento: number }>(
    `SELECT count(*) FILTER (WHERE ${filtroDoDia})::int AS usados,
            count(*) FILTER (WHERE ambiente = $1 AND empregador_nr_insc = $2 AND status = 'em_andamento'
                               AND created_at > now() - interval '${MINUTOS_TRAVADO} minutes')::int AS andamento
       FROM esocial_downloads WHERE ambiente = $1 AND empregador_nr_insc = $2`,
    [ambiente, nrInsc]
  )
  const usados = linha?.usados ?? 0
  return {
    ambiente,
    empregador: nrInsc,
    usadosHoje: usados,
    limite: LIMITE_DIARIO,
    restantes: Math.max(0, LIMITE_DIARIO - usados),
    bloqueadoCalendario: bloqueadoPeloCalendario(agora),
    emAndamento: (linha?.andamento ?? 0) > 0,
  }
}

interface Contexto {
  empresaId: string
  ambiente: AmbienteEsocial
  empregador: { tpInsc: string; nrInsc: string }
  certId: string
  secret: { pfxBase64: string; password: string }
  certPem: string
  privateKeyPem: string
}

async function contexto(empresaId: string): Promise<Contexto> {
  const { environment: ambiente } = ambienteAtual()
  const empregador = await empregadorDaEmpresa(empresaId)
  // Mesmo certificado do envio: o do próprio órgão ou o do procurador, conforme a empresa
  const { id: certId } = await certificadoAtivo(empresaId)
  const { secret, material } = await loadEventCertificate(certId)
  return { empresaId, ambiente, empregador, certId, secret, certPem: material.certPem, privateKeyPem: material.privateKeyPem }
}

/**
 * Reserva um acesso: trava o empregador, solta acessos esquecidos em andamento, confere
 * que não há outro em andamento e que a cota do dia não acabou, e grava a linha.
 */
async function reservarAcesso(
  ctx: Contexto,
  dados: { operacao: "consulta_trabalhador" | "download_id"; filtro: unknown; buscaId: string; funcionarioId: string | null; userId: string }
): Promise<string> {
  return withTransaction(async (client) => {
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`esocial-download:${ctx.ambiente}:${ctx.empregador.nrInsc}`])
    await client.query(
      `UPDATE esocial_downloads SET status = 'erro', mensagem = 'Interrompido sem resposta.', concluido_em = now()
        WHERE ambiente = $1 AND empregador_nr_insc = $2 AND status = 'em_andamento'
          AND created_at <= now() - interval '${MINUTOS_TRAVADO} minutes'`,
      [ctx.ambiente, ctx.empregador.nrInsc]
    )
    const { rows: [andamento] } = await client.query(
      "SELECT 1 FROM esocial_downloads WHERE ambiente = $1 AND empregador_nr_insc = $2 AND status = 'em_andamento'",
      [ctx.ambiente, ctx.empregador.nrInsc]
    )
    if (andamento) throw new HttpError(409, "Já há uma busca no eSocial em andamento para este empregador. Aguarde ela terminar.")
    const { rows: [cota] } = await client.query<{ usados: number }>(
      `SELECT count(*)::int AS usados FROM esocial_downloads WHERE ${filtroDoDia}`,
      [ctx.ambiente, ctx.empregador.nrInsc]
    )
    if ((cota?.usados ?? 0) >= LIMITE_DIARIO) {
      throw new HttpError(429, `O eSocial permite ${LIMITE_DIARIO} consultas por dia para este empregador e elas já foram usadas hoje. Tente amanhã.`)
    }
    const { rows: [linha] } = await client.query<{ id: string }>(
      `INSERT INTO esocial_downloads (empresa_id, funcionario_id, empregador_nr_insc, ambiente, operacao, filtro, certificate_id, busca_id, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
      [ctx.empresaId, dados.funcionarioId, ctx.empregador.nrInsc, ctx.ambiente, dados.operacao, JSON.stringify(dados.filtro), ctx.certId, dados.buscaId, dados.userId]
    )
    return linha.id
  })
}

async function concluirAcesso(
  id: string,
  campos: { status: "concluido" | "erro"; cdResposta: number | null; mensagem: string; qtdeTotal?: number | null; resultado?: unknown }
) {
  await query(
    `UPDATE esocial_downloads
        SET status = $2, cd_resposta = $3, mensagem = $4, qtde_total = $5, resultado = $6, concluido_em = now()
      WHERE id = $1`,
    [id, campos.status, campos.cdResposta, campos.mensagem, campos.qtdeTotal ?? null, campos.resultado === undefined ? null : JSON.stringify(campos.resultado)]
  )
}

/** Assina, envia e devolve a resposta; erro de rede encerra o acesso com erro. */
async function acessar(ctx: Contexto, acessoId: string, chamada: ChamadaSoap, enviar: EnviarSoap): Promise<string> {
  const assinado = signEventXml(chamada.xml, ctx.certPem, ctx.privateKeyPem)
  try {
    return await enviar(chamada.url, chamada.soapAction, chamada.envelope(assinado), {
      pfx: Buffer.from(ctx.secret.pfxBase64, "base64"),
      passphrase: ctx.secret.password,
    })
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Falha de comunicação com o eSocial"
    await concluirAcesso(acessoId, { status: "erro", cdResposta: null, mensagem: msg })
    throw new HttpError(502, msg)
  }
}

export interface EventoEncontrado {
  id: string
  nrRec: string | null
  tipo: string | null
  baixado: boolean
  mensagem: string
}

export interface ResultadoBusca {
  buscaId: string
  periodo: { dtIni: string; dtFim: string }
  totalNoEsocial: number
  eventos: EventoEncontrado[]
  previa: ResultadoImportacao | null
  avisos: string[]
  cota: SituacaoCota
}

/**
 * Histórico de um trabalhador no eSocial: consulta os eventos recebidos no período (até 31
 * dias; 1 acesso) e baixa os encontrados (até 50; 1 acesso). Devolve a prévia do importador;
 * nada é gravado no cadastro até importarBusca.
 */
export async function buscarHistoricoTrabalhador(params: {
  empresaId: string
  funcionarioId: string
  userId: string
  dtIni?: Date | null
  dtFim?: Date | null
  enviar?: EnviarSoap
  agora?: Date
}): Promise<ResultadoBusca> {
  const agora = params.agora ?? new Date()
  const enviar = params.enviar ?? enviarPadrao
  const func = await queryOne<{ cpf: string; nome: string }>(
    "SELECT cpf, nome FROM funcionarios WHERE id = $1 AND empresa_id = $2",
    [params.funcionarioId, params.empresaId]
  )
  if (!func) throw new HttpError(404, "Funcionário não encontrado nesta empresa.")
  const cpf = String(func.cpf ?? "").replace(/\D/g, "")
  if (cpf.length !== 11) throw new HttpError(400, "O funcionário não tem CPF válido para consultar o eSocial.")
  if (bloqueadoPeloCalendario(agora)) throw new HttpError(400, "O eSocial não aceita consultas entre os dias 1 e 7 do mês. Tente a partir do dia 8.")

  let janela
  try {
    janela = janelaDaConsulta({ dtIni: params.dtIni, dtFim: params.dtFim, agora })
  } catch (err) {
    throw new HttpError(400, err instanceof Error ? err.message : "Período inválido.")
  }

  const ctx = await contexto(params.empresaId)
  const buscaId = randomUUID()
  const avisos: string[] = []
  const periodo = { dtIni: janela.dtIni.toISOString(), dtFim: janela.dtFim.toISOString() }

  // 1. Consulta dos identificadores
  const consulta = consultaTrabalhador({ ambiente: ctx.ambiente, empregador: ctx.empregador, cpf, ...janela })
  const consultaId = await reservarAcesso(ctx, {
    operacao: "consulta_trabalhador",
    filtro: { cpf, ...periodo },
    buscaId,
    funcionarioId: params.funcionarioId,
    userId: params.userId,
  })
  const retConsulta = lerRetornoConsulta(await acessar(ctx, consultaId, consulta, enviar))
  const msgConsulta = mensagemDoRetorno(retConsulta)
  await concluirAcesso(consultaId, {
    status: consultaOk(retConsulta) ? "concluido" : "erro",
    cdResposta: retConsulta.cdResposta,
    mensagem: msgConsulta,
    qtdeTotal: retConsulta.qtdeTotal,
    resultado: retConsulta.identificadores,
  })
  if (!consultaOk(retConsulta)) throw new HttpError(retConsulta.cdResposta === 405 ? 429 : 400, msgConsulta)

  const ids = retConsulta.identificadores
  if (retConsulta.qtdeTotal > ids.length) {
    avisos.push(`O eSocial tem ${retConsulta.qtdeTotal} eventos no período e devolve 50 por vez. Diminua o período para trazer os demais.`)
  }
  if (!ids.length) {
    return { buscaId, periodo, totalNoEsocial: 0, eventos: [], previa: null, avisos, cota: await situacaoDaCota(params.empresaId, agora) }
  }

  // 2. Download dos eventos encontrados
  const eventos: EventoEncontrado[] = ids.map((i) => ({ id: i.id, nrRec: i.nrRec || null, tipo: null, baixado: false, mensagem: "" }))
  let downloadId: string
  try {
    downloadId = await reservarAcesso(ctx, {
      operacao: "download_id",
      filtro: { ids: ids.map((i) => i.id) },
      buscaId,
      funcionarioId: params.funcionarioId,
      userId: params.userId,
    })
  } catch (err) {
    if (err instanceof HttpError && err.status === 429) {
      avisos.push("Os eventos foram encontrados, mas a cota de hoje acabou antes do download. Busque de novo amanhã.")
      return { buscaId, periodo, totalNoEsocial: retConsulta.qtdeTotal, eventos, previa: null, avisos, cota: await situacaoDaCota(params.empresaId, agora) }
    }
    throw err
  }
  const download = downloadPorId({ ambiente: ctx.ambiente, empregador: ctx.empregador, ids: ids.map((i) => i.id) })
  const retDownload = lerRetornoDownload(await acessar(ctx, downloadId, download, enviar))
  const okDownload = retDownload.cdResposta === 201
  await concluirAcesso(downloadId, {
    status: okDownload ? "concluido" : "erro",
    cdResposta: retDownload.cdResposta,
    mensagem: mensagemDoRetorno(retDownload),
    qtdeTotal: retDownload.arquivos.length,
    resultado: retDownload.arquivos,
  })
  if (!okDownload) throw new HttpError(retDownload.cdResposta === 405 ? 429 : 400, mensagemDoRetorno(retDownload))

  for (const arq of retDownload.arquivos) {
    const ev = eventos.find((e) => e.id === arq.id) ?? (arq.id ? eventos[eventos.push({ id: arq.id, nrRec: arq.nrRec, tipo: null, baixado: false, mensagem: "" }) - 1] : null)
    if (!ev) continue
    ev.baixado = !!arq.xml && arq.cdResposta === 201
    ev.tipo = tipoDoEvento(arq.xml)
    ev.nrRec = arq.nrRec ?? ev.nrRec
    ev.mensagem = arq.descResposta
  }
  const naoBaixados = eventos.filter((e) => !e.baixado).length
  if (naoBaixados) {
    avisos.push(`${naoBaixados} evento(s) não vieram no download (não processados ou sem perfil de procuração para esse tipo de evento).`)
  }

  const previa = await previaDosArquivos(params.empresaId, params.userId, retDownload.arquivos, false, avisos)
  return { buscaId, periodo, totalNoEsocial: retConsulta.qtdeTotal, eventos, previa, avisos, cota: await situacaoDaCota(params.empresaId, agora) }
}

async function previaDosArquivos(
  empresaId: string,
  userId: string,
  arquivos: { id: string | null; xml: string | null; cdResposta: number | null }[],
  gravar: boolean,
  avisos: string[]
): Promise<ResultadoImportacao | null> {
  const files = arquivos
    .filter((a) => a.xml && a.cdResposta === 201)
    .map((a, i) => ({ name: `${a.id ?? `evento-${i + 1}`}.xml`, data: new TextEncoder().encode(a.xml!) }))
  if (!files.length) return null
  try {
    return await importarEsocial({ empresaId, userId, files, gravar })
  } catch (err) {
    if (gravar) throw err
    avisos.push(err instanceof Error ? err.message : "Os eventos baixados não puderam ser lidos.")
    return null
  }
}

/** Grava no cadastro os eventos de uma busca já baixada, sem acessar o eSocial de novo. */
export async function importarBusca(params: { buscaId: string; empresaId: string; userId: string }): Promise<ResultadoImportacao> {
  return withTransaction(async (client) => {
    const { rows: [linha] } = await client.query<{ id: string; resultado: { id: string | null; xml: string | null; cdResposta: number | null }[] | null; importado_em: string | null }>(
      `SELECT id, resultado, importado_em FROM esocial_downloads
        WHERE busca_id = $1 AND empresa_id = $2 AND operacao = 'download_id' AND status = 'concluido'
        FOR UPDATE`,
      [params.buscaId, params.empresaId]
    )
    if (!linha) throw new HttpError(404, "Busca não encontrada ou sem eventos baixados.")
    if (linha.importado_em) throw new HttpError(409, "Os eventos desta busca já foram importados.")
    const resultado = await previaDosArquivos(params.empresaId, params.userId, linha.resultado ?? [], true, [])
    if (!resultado) throw new HttpError(400, "A busca não tem eventos para importar.")
    await client.query("UPDATE esocial_downloads SET importado_em = now() WHERE id = $1", [linha.id])
    return resultado
  })
}
