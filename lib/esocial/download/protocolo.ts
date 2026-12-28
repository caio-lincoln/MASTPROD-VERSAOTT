/**
 * Consulta de identificadores e download de eventos do eSocial ("download cirúrgico").
 * Manual de Orientação do Desenvolvedor v1.16, seções 7.7 e 7.8; pacote de comunicação v1.6
 * (biblioteca/comunicacao/WSDL e XSD). Funções puras, sem rede e sem banco: testáveis com
 * `node --test`. Este arquivo não importa nada de propósito.
 */

export type AmbienteEsocial = "production" | "homologation"

/** No máximo 10 acessos por dia e por empregador, somando consulta e download. */
export const LIMITE_DIARIO = 10
/** A consulta por trabalhador cobre no máximo 31 dias. */
export const INTERVALO_MAXIMO_DIAS = 31
/** Até 50 identificadores por consulta e 50 eventos por download. */
export const MAXIMO_POR_CHAMADA = 50

const HORA = 60 * 60 * 1000
const DIA = 24 * HORA

export const SERVICOS = {
  consulta: {
    url: {
      production: "https://webservices.download.esocial.gov.br/servicos/empregador/dwlcirurgico/WsConsultarIdentificadoresEventos.svc",
      homologation:
        "https://webservices.producaorestrita.esocial.gov.br/servicos/empregador/dwlcirurgico/WsConsultarIdentificadoresEventos.svc",
    },
    ns: "http://www.esocial.gov.br/servicos/empregador/consulta/identificadores-eventos/v1_0_0",
    servico: "ServicoConsultarIdentificadoresEventos",
  },
  download: {
    url: {
      production: "https://webservices.download.esocial.gov.br/servicos/empregador/dwlcirurgico/WsSolicitarDownloadEventos.svc",
      homologation:
        "https://webservices.producaorestrita.esocial.gov.br/servicos/empregador/dwlcirurgico/WsSolicitarDownloadEventos.svc",
    },
    ns: "http://www.esocial.gov.br/servicos/empregador/download/solicitacao/v1_0_0",
    servico: "ServicoSolicitarDownloadEventos",
  },
} as const

const NS_CONSULTA_TRABALHADOR = "http://www.esocial.gov.br/schema/consulta/identificadores-eventos/trabalhador/v1_0_0"
const NS_DOWNLOAD_POR_ID = "http://www.esocial.gov.br/schema/download/solicitacao/id/v1_0_0"

export interface IdeEmpregador {
  tpInsc: string
  nrInsc: string
}

export interface ChamadaSoap {
  url: string
  soapAction: string
  /** XML de negócio ainda sem assinatura (a assinatura vai dentro de <eSocial>) */
  xml: string
  /** Monta o envelope SOAP com o XML já assinado */
  envelope: (xmlAssinado: string) => string
}

const escapar = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
const digitos = (v: string | null | undefined) => String(v ?? "").replace(/\D/g, "")

function envelope(ns: string, operacao: string, parametro: string, corpo: string): string {
  const semDeclaracao = corpo.replace(/^\s*<\?xml[^>]*\?>\s*/i, "")
  return (
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:v1="${ns}">` +
    `<soap:Header/><soap:Body><v1:${operacao}><v1:${parametro}>${semDeclaracao}</v1:${parametro}></v1:${operacao}></soap:Body>` +
    `</soap:Envelope>`
  )
}

function ideEmpregadorXml(ide: IdeEmpregador): string {
  if (!/^[12]$/.test(ide.tpInsc)) throw new Error("Tipo de inscrição do empregador inválido.")
  if (!/^\d{8,15}$/.test(ide.nrInsc)) throw new Error("Inscrição do empregador inválida para a consulta.")
  return `<ideEmpregador><tpInsc>${ide.tpInsc}</tpInsc><nrInsc>${ide.nrInsc}</nrInsc></ideEmpregador>`
}

// ---------------------------------------------------------------------------
// Datas (o eSocial trabalha no horário de Brasília)
// ---------------------------------------------------------------------------

const FMT_SP = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
})

function partesSP(d: Date) {
  const p = Object.fromEntries(FMT_SP.formatToParts(d).map((x) => [x.type, x.value]))
  return { ano: p.year, mes: p.month, dia: p.day, hora: p.hour, minuto: p.minute, segundo: p.second }
}

/** Data/hora de Brasília no formato xs:dateTime sem fuso (AAAA-MM-DDThh:mm:ss). */
export function dataHoraBrasilia(d: Date): string {
  const p = partesSP(d)
  return `${p.ano}-${p.mes}-${p.dia}T${p.hora}:${p.minuto}:${p.segundo}`
}

/** Dia (AAAA-MM-DD) em Brasília: a cota diária conta por este dia. */
export function diaBrasilia(d: Date): string {
  const p = partesSP(d)
  return `${p.ano}-${p.mes}-${p.dia}`
}

/** Entre os dias 1 e 7 de cada mês o eSocial não aceita consultas nem downloads. */
export function bloqueadoPeloCalendario(agora: Date): boolean {
  return Number(partesSP(agora).dia) <= 7
}

/**
 * Ajusta e confere o período da consulta por trabalhador: o fim fica até uma hora antes de
 * agora, o início antes do fim e o intervalo em até 31 dias.
 */
export function janelaDaConsulta(params: { dtIni?: Date | null; dtFim?: Date | null; agora: Date }): { dtIni: Date; dtFim: Date } {
  const limite = new Date(params.agora.getTime() - HORA - 60 * 1000)
  const dtFim = params.dtFim && params.dtFim.getTime() < limite.getTime() ? params.dtFim : limite
  const dtIni = params.dtIni ?? new Date(dtFim.getTime() - 30 * DIA)
  if (Number.isNaN(dtIni.getTime()) || Number.isNaN(dtFim.getTime())) throw new Error("Período inválido.")
  if (dtIni.getTime() >= dtFim.getTime()) throw new Error("A data inicial precisa ser anterior à final (e a final, até uma hora antes de agora).")
  if (dtFim.getTime() - dtIni.getTime() > INTERVALO_MAXIMO_DIAS * DIA) {
    throw new Error(`O eSocial aceita no máximo ${INTERVALO_MAXIMO_DIAS} dias por consulta.`)
  }
  return { dtIni, dtFim }
}

// ---------------------------------------------------------------------------
// Requisições
// ---------------------------------------------------------------------------

export function consultaTrabalhador(params: {
  ambiente: AmbienteEsocial
  empregador: IdeEmpregador
  cpf: string
  dtIni: Date
  dtFim: Date
}): ChamadaSoap {
  const cpf = digitos(params.cpf)
  if (cpf.length !== 11) throw new Error("CPF do trabalhador inválido.")
  const s = SERVICOS.consulta
  const operacao = "ConsultarIdentificadoresEventosTrabalhador"
  return {
    url: s.url[params.ambiente],
    soapAction: `${s.ns}/${s.servico}/${operacao}`,
    xml:
      `<eSocial xmlns="${NS_CONSULTA_TRABALHADOR}"><consultaIdentificadoresEvts>` +
      ideEmpregadorXml(params.empregador) +
      `<consultaEvtsTrabalhador><cpfTrab>${cpf}</cpfTrab>` +
      `<dtIni>${dataHoraBrasilia(params.dtIni)}</dtIni><dtFim>${dataHoraBrasilia(params.dtFim)}</dtFim></consultaEvtsTrabalhador>` +
      `</consultaIdentificadoresEvts></eSocial>`,
    envelope: (assinado) => envelope(s.ns, operacao, "consultaEventosTrabalhador", assinado),
  }
}

export function downloadPorId(params: { ambiente: AmbienteEsocial; empregador: IdeEmpregador; ids: string[] }): ChamadaSoap {
  const ids = [...new Set(params.ids.map((i) => i.trim()).filter(Boolean))]
  if (!ids.length) throw new Error("Informe ao menos um evento para baixar.")
  if (ids.length > MAXIMO_POR_CHAMADA) throw new Error(`No máximo ${MAXIMO_POR_CHAMADA} eventos por download.`)
  const s = SERVICOS.download
  const operacao = "SolicitarDownloadEventosPorId"
  return {
    url: s.url[params.ambiente],
    soapAction: `${s.ns}/${s.servico}/${operacao}`,
    xml:
      `<eSocial xmlns="${NS_DOWNLOAD_POR_ID}"><download>` +
      ideEmpregadorXml(params.empregador) +
      `<solicDownloadEvtsPorId>${ids.map((id) => `<id>${escapar(id)}</id>`).join("")}</solicDownloadEvtsPorId>` +
      `</download></eSocial>`,
    envelope: (assinado) => envelope(s.ns, operacao, "solicitacao", assinado),
  }
}

// ---------------------------------------------------------------------------
// Retornos
// ---------------------------------------------------------------------------

const TAG = (nome: string) => `(?:[\\w.-]+:)?${nome}`

function primeiro(xml: string, nome: string): string | null {
  const m = new RegExp(`<${TAG(nome)}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${TAG(nome)}>`, "i").exec(xml)
  return m ? m[1].trim() : null
}

function blocos(xml: string, nome: string): { atributos: string; conteudo: string; inteiro: string }[] {
  const re = new RegExp(`<${TAG(nome)}(\\s[^>]*)?>([\\s\\S]*?)<\\/${TAG(nome)}>`, "gi")
  return [...xml.matchAll(re)].map((m) => ({ atributos: m[1] ?? "", conteudo: m[2], inteiro: m[0] }))
}

function atributo(atributos: string, nome: string): string | null {
  return new RegExp(`\\b${nome}="([^"]*)"`).exec(atributos)?.[1] ?? null
}

/** O XML de retorno às vezes vem escapado dentro do SOAP (&lt;eSocial…): desfaz isso. */
function desescapar(xml: string): string {
  if (!/&lt;(?:[\w.-]+:)?eSocial/i.test(xml)) return xml
  return xml.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&")
}

export interface RetornoBase {
  cdResposta: number | null
  descResposta: string
  /** Erro de transporte (SOAP Fault, HTML de erro) quando não houve resposta do eSocial */
  falha: string | null
}

export interface RetornoConsulta extends RetornoBase {
  qtdeTotal: number
  dhUltimoEvtRetornado: string | null
  identificadores: { id: string; nrRec: string }[]
}

export interface ArquivoBaixado {
  id: string | null
  nrRec: string | null
  cdResposta: number | null
  descResposta: string
  /** Bloco <arquivo> inteiro (evento + recibo), pronto para o importador */
  xml: string | null
}

export interface RetornoDownload extends RetornoBase {
  arquivos: ArquivoBaixado[]
}

function base(soap: string, statusDe: string): RetornoBase {
  const cd = primeiro(statusDe, "cdResposta")
  if (cd === null) {
    const fault = primeiro(soap, "faultstring")
    return {
      cdResposta: null,
      descResposta: "",
      falha: fault ? `Erro SOAP no eSocial: ${fault}` : `Retorno inesperado do eSocial: ${soap.replace(/\s+/g, " ").slice(0, 300)}`,
    }
  }
  return { cdResposta: Number(cd), descResposta: primeiro(statusDe, "descResposta") ?? "", falha: null }
}

export function lerRetornoConsulta(soapXml: string): RetornoConsulta {
  const xml = desescapar(soapXml)
  const status = primeiro(xml, "status") ?? ""
  const r = base(xml, status)
  const ret = primeiro(xml, "retornoIdentificadoresEvts") ?? ""
  return {
    ...r,
    qtdeTotal: Number(primeiro(ret, "qtdeTotEvtsConsulta") ?? 0) || 0,
    dhUltimoEvtRetornado: primeiro(ret, "dhUltimoEvtRetornado"),
    identificadores: blocos(ret, "identificadorEvt")
      .map((b) => ({ id: primeiro(b.conteudo, "id") ?? "", nrRec: primeiro(b.conteudo, "nrRec") ?? "" }))
      .filter((i) => i.id),
  }
}

export function lerRetornoDownload(soapXml: string): RetornoDownload {
  const xml = desescapar(soapXml)
  // O status geral vem antes de retornoSolicDownloadEvts; cada arquivo tem o próprio status
  const inicioRetorno = xml.search(new RegExp(`<${TAG("retornoSolicDownloadEvts")}[\\s>]`, "i"))
  const cabecalho = inicioRetorno >= 0 ? xml.slice(0, inicioRetorno) : xml
  const r = base(xml, primeiro(cabecalho, "status") ?? "")
  const corpo = inicioRetorno >= 0 ? xml.slice(inicioRetorno) : ""
  const arquivos = blocos(corpo, "arquivo").map((b) => {
    const antesDoEvento = b.conteudo.split(new RegExp(`<${TAG("(?:evt|rec)")}[\\s>]`, "i"))[0]
    const st = primeiro(antesDoEvento, "status") ?? ""
    const evt = new RegExp(`<${TAG("evt")}(\\s[^>]*)?>`, "i").exec(b.conteudo)
    const rec = new RegExp(`<${TAG("rec")}(\\s[^>]*)?>`, "i").exec(b.conteudo)
    const cd = primeiro(st, "cdResposta")
    return {
      id: evt ? atributo(evt[1] ?? "", "Id") : null,
      nrRec: rec ? atributo(rec[1] ?? "", "nrRec") : null,
      cdResposta: cd === null ? null : Number(cd),
      descResposta: primeiro(st, "descResposta") ?? "",
      xml: evt ? b.inteiro : null,
    }
  })
  return { ...r, arquivos }
}

// ---------------------------------------------------------------------------
// Mensagens
// ---------------------------------------------------------------------------

const MENSAGENS: Record<number, string> = {
  201: "Consulta realizada com sucesso.",
  203: "Consulta realizada; há mais eventos do que os 50 retornados.",
  301: "Erro de sistema no eSocial. Tente mais tarde.",
  307: "O eSocial não conseguiu validar o solicitante (sistema CNPJ/CPF). Tente mais tarde.",
  308: "O eSocial não conseguiu processar a solicitação. Tente mais tarde.",
  309: "O eSocial não conseguiu consultar a procuração eletrônica (RFB). Tente mais tarde.",
  310: "O eSocial não conseguiu consultar a procuração eletrônica (Caixa). Tente mais tarde.",
  402: "Solicitação inválida.",
  403: "O eSocial não aceita consultas entre os dias 1 e 7 do mês.",
  404: "Já existe uma consulta em andamento para este empregador. Aguarde e tente de novo.",
  405: "O limite diário de consultas do eSocial para este empregador acabou. Tente amanhã.",
  406: "Nenhum evento encontrado no período.",
  407: "O certificado não tem perfil de procuração eletrônica para consultar este tipo de evento.",
  408: "Eventos demais na mesma solicitação.",
  409: "A data final precisa ser até uma hora antes de agora.",
  410: "O intervalo máximo é de 31 dias.",
  411: "O certificado não é da empresa, do representante legal nem de um procurador habilitado.",
  417: "Erro na estrutura da solicitação.",
}

/** Texto para o usuário: o do eSocial quando vier, com a explicação conhecida do código. */
export function mensagemDoRetorno(r: RetornoBase): string {
  if (r.falha) return r.falha
  const conhecida = r.cdResposta !== null ? MENSAGENS[r.cdResposta] : undefined
  return conhecida ?? (r.descResposta || `Resposta ${r.cdResposta ?? "sem código"} do eSocial.`)
}

/** 201/203 = deu certo; 406 = deu certo, mas sem eventos no período. */
export const consultaOk = (r: RetornoBase) => r.cdResposta === 201 || r.cdResposta === 203 || r.cdResposta === 406

const TIPOS: Record<string, string> = {
  evtInfoEmpregador: "S-1000",
  evtTabEstab: "S-1005",
  evtTabAmbiente: "S-1060",
  evtRemun: "S-1200",
  evtRmnRPPS: "S-1202",
  evtPgtos: "S-1210",
  evtAdmPrelim: "S-2190",
  evtAdmissao: "S-2200",
  evtAltCadastral: "S-2205",
  evtAltContratual: "S-2206",
  evtCAT: "S-2210",
  evtMonit: "S-2220",
  evtToxic: "S-2221",
  evtAfastTemp: "S-2230",
  evtExpRisco: "S-2240",
  evtInsApo: "S-2241",
  evtAvPrevio: "S-2250",
  evtDeslig: "S-2299",
  evtTSVInicio: "S-2300",
  evtTSVAltContr: "S-2306",
  evtTSVTermino: "S-2399",
  evtExclusao: "S-3000",
}

/** Tipo do evento (S-xxxx) a partir do XML baixado; o nome da tag quando não conhecido. */
export function tipoDoEvento(xml: string | null): string | null {
  if (!xml) return null
  const tag = /<(?:[\w.-]+:)?(evt[A-Z]\w*)[\s>]/.exec(xml)?.[1]
  return tag ? TIPOS[tag] ?? tag : null
}
