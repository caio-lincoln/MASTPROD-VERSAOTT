import { test } from "node:test"
import assert from "node:assert/strict"
import {
  bloqueadoPeloCalendario,
  consultaOk,
  consultaTrabalhador,
  dataHoraBrasilia,
  diaBrasilia,
  downloadPorId,
  janelaDaConsulta,
  lerRetornoConsulta,
  lerRetornoDownload,
  mensagemDoRetorno,
  tipoDoEvento,
} from "./protocolo.ts"

const empregador = { tpInsc: "1", nrInsc: "11222333" }

test("datas em Brasília (UTC-3)", () => {
  assert.equal(dataHoraBrasilia(new Date("2026-12-16T02:30:00Z")), "2026-12-15T23:30:00")
  assert.equal(diaBrasilia(new Date("2026-12-16T02:30:00Z")), "2026-12-15")
})

test("dias 1 a 7 bloqueados, pelo dia de Brasília", () => {
  assert.equal(bloqueadoPeloCalendario(new Date("2026-12-07T12:00:00Z")), true)
  assert.equal(bloqueadoPeloCalendario(new Date("2026-12-08T12:00:00Z")), false)
  // 8/12 01:00 UTC ainda é 7/12 em Brasília
  assert.equal(bloqueadoPeloCalendario(new Date("2026-12-08T01:00:00Z")), true)
  assert.equal(bloqueadoPeloCalendario(new Date("2026-12-01T12:00:00Z")), true)
})

test("janela: fim até uma hora antes de agora, padrão de 30 dias", () => {
  const agora = new Date("2026-12-16T15:00:00Z")
  const { dtIni, dtFim } = janelaDaConsulta({ agora })
  assert.ok(dtFim.getTime() <= agora.getTime() - 60 * 60 * 1000)
  assert.equal(Math.round((dtFim.getTime() - dtIni.getTime()) / 86400000), 30)
  // fim no futuro é trazido para antes de agora - 1h
  const futuro = janelaDaConsulta({ agora, dtIni: new Date("2026-12-10T00:00:00Z"), dtFim: new Date("2026-12-20T00:00:00Z") })
  assert.ok(futuro.dtFim.getTime() <= agora.getTime() - 60 * 60 * 1000)
})

test("janela: recusa mais de 31 dias e início depois do fim", () => {
  const agora = new Date("2026-12-16T15:00:00Z")
  assert.throws(() => janelaDaConsulta({ agora, dtIni: new Date("2026-10-01T00:00:00Z"), dtFim: new Date("2026-12-01T00:00:00Z") }), /31 dias/)
  assert.throws(() => janelaDaConsulta({ agora, dtIni: new Date("2026-12-10T00:00:00Z"), dtFim: new Date("2026-12-09T00:00:00Z") }), /anterior/)
})

test("consulta por trabalhador: XML, ação SOAP e envelope", () => {
  const c = consultaTrabalhador({
    ambiente: "homologation",
    empregador,
    cpf: "529.982.247-25",
    dtIni: new Date("2026-11-16T03:00:00Z"),
    dtFim: new Date("2026-12-16T03:00:00Z"),
  })
  assert.match(c.url, /producaorestrita.*dwlcirurgico\/WsConsultarIdentificadoresEventos\.svc$/)
  assert.equal(
    c.soapAction,
    "http://www.esocial.gov.br/servicos/empregador/consulta/identificadores-eventos/v1_0_0/ServicoConsultarIdentificadoresEventos/ConsultarIdentificadoresEventosTrabalhador"
  )
  assert.equal(
    c.xml,
    '<eSocial xmlns="http://www.esocial.gov.br/schema/consulta/identificadores-eventos/trabalhador/v1_0_0"><consultaIdentificadoresEvts>' +
      "<ideEmpregador><tpInsc>1</tpInsc><nrInsc>11222333</nrInsc></ideEmpregador>" +
      "<consultaEvtsTrabalhador><cpfTrab>52998224725</cpfTrab><dtIni>2026-11-16T00:00:00</dtIni><dtFim>2026-12-16T00:00:00</dtFim></consultaEvtsTrabalhador>" +
      "</consultaIdentificadoresEvts></eSocial>"
  )
  const env = c.envelope('<?xml version="1.0"?><eSocial>assinado</eSocial>')
  assert.match(env, /<v1:ConsultarIdentificadoresEventosTrabalhador><v1:consultaEventosTrabalhador><eSocial>assinado<\/eSocial><\/v1:consultaEventosTrabalhador>/)
  assert.ok(!env.includes('<?xml version="1.0"?><eSocial'))
})

test("consulta: produção usa o host de download", () => {
  const c = consultaTrabalhador({ ambiente: "production", empregador, cpf: "52998224725", dtIni: new Date(0), dtFim: new Date(1000) })
  assert.match(c.url, /^https:\/\/webservices\.download\.esocial\.gov\.br\//)
})

test("consulta: valida CPF e inscrição", () => {
  assert.throws(() => consultaTrabalhador({ ambiente: "production", empregador, cpf: "123", dtIni: new Date(0), dtFim: new Date(1) }), /CPF/)
  assert.throws(
    () => consultaTrabalhador({ ambiente: "production", empregador: { tpInsc: "1", nrInsc: "1234" }, cpf: "52998224725", dtIni: new Date(0), dtFim: new Date(1) }),
    /Inscrição/
  )
})

test("download por Id: até 50, sem repetidos", () => {
  const d = downloadPorId({ ambiente: "production", empregador, ids: ["ID1", "ID1", "ID2"] })
  assert.match(d.xml, /<solicDownloadEvtsPorId><id>ID1<\/id><id>ID2<\/id><\/solicDownloadEvtsPorId>/)
  assert.match(d.xml, /xmlns="http:\/\/www\.esocial\.gov\.br\/schema\/download\/solicitacao\/id\/v1_0_0"/)
  assert.equal(
    d.soapAction,
    "http://www.esocial.gov.br/servicos/empregador/download/solicitacao/v1_0_0/ServicoSolicitarDownloadEventos/SolicitarDownloadEventosPorId"
  )
  assert.match(d.envelope("<eSocial/>"), /<v1:SolicitarDownloadEventosPorId><v1:solicitacao><eSocial\/>/)
  assert.throws(() => downloadPorId({ ambiente: "production", empregador, ids: Array.from({ length: 51 }, (_, i) => `ID${i}`) }), /50/)
  assert.throws(() => downloadPorId({ ambiente: "production", empregador, ids: [] }), /ao menos/)
})

const soap = (corpo: string) =>
  `<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><ConsultarIdentificadoresEventosTrabalhadorResponse xmlns="http://www.esocial.gov.br/servicos/empregador/consulta/identificadores-eventos/v1_0_0"><ConsultarIdentificadoresEventosTrabalhadorResult>${corpo}</ConsultarIdentificadoresEventosTrabalhadorResult></ConsultarIdentificadoresEventosTrabalhadorResponse></s:Body></s:Envelope>`

test("retorno da consulta com identificadores", () => {
  const r = lerRetornoConsulta(
    soap(
      `<eSocial xmlns="http://www.esocial.gov.br/schema/consulta/identificadores-eventos/retorno/v1_0_0"><retornoConsultaIdentificadoresEvts>` +
        `<status><cdResposta>201</cdResposta><descResposta>Consulta realizada com sucesso.</descResposta></status>` +
        `<retornoIdentificadoresEvts><qtdeTotEvtsConsulta>2</qtdeTotEvtsConsulta><dhUltimoEvtRetornado>2026-12-10T10:00:00</dhUltimoEvtRetornado>` +
        `<identificadoresEvts><identificadorEvt><id>ID1</id><nrRec>1.1.000</nrRec></identificadorEvt><identificadorEvt><id>ID2</id><nrRec>1.1.001</nrRec></identificadorEvt></identificadoresEvts>` +
        `</retornoIdentificadoresEvts></retornoConsultaIdentificadoresEvts></eSocial>`
    )
  )
  assert.equal(r.cdResposta, 201)
  assert.equal(r.qtdeTotal, 2)
  assert.deepEqual(r.identificadores, [
    { id: "ID1", nrRec: "1.1.000" },
    { id: "ID2", nrRec: "1.1.001" },
  ])
  assert.ok(consultaOk(r))
})

test("retorno da consulta escapado, sem eventos e com erro", () => {
  const escapado = lerRetornoConsulta(soap(`&lt;eSocial&gt;&lt;retornoConsultaIdentificadoresEvts&gt;&lt;status&gt;&lt;cdResposta&gt;406&lt;/cdResposta&gt;&lt;descResposta&gt;Nada&lt;/descResposta&gt;&lt;/status&gt;&lt;/retornoConsultaIdentificadoresEvts&gt;&lt;/eSocial&gt;`))
  assert.equal(escapado.cdResposta, 406)
  assert.equal(escapado.identificadores.length, 0)
  assert.ok(consultaOk(escapado))

  const limite = lerRetornoConsulta(soap(`<eSocial><retornoConsultaIdentificadoresEvts><status><cdResposta>405</cdResposta><descResposta>x</descResposta></status></retornoConsultaIdentificadoresEvts></eSocial>`))
  assert.ok(!consultaOk(limite))
  assert.match(mensagemDoRetorno(limite), /limite diário/)

  const fault = lerRetornoConsulta(`<s:Envelope><s:Body><s:Fault><faultstring>Acesso negado</faultstring></s:Fault></s:Body></s:Envelope>`)
  assert.equal(fault.cdResposta, null)
  assert.match(mensagemDoRetorno(fault), /Acesso negado/)
})

test("retorno do download: status geral e por arquivo, evento e recibo", () => {
  const evento =
    `<eSocial xmlns="http://www.esocial.gov.br/schema/evt/evtExpRisco/v_S_01_03_00"><evtExpRisco Id="ID1"><ideEvento><indRetif>1</indRetif></ideEvento></evtExpRisco></eSocial>`
  const recibo = `<eSocial xmlns="http://www.esocial.gov.br/schema/evt/retornoEvento/v1_2_0"><retornoEvento><recibo><nrRecibo>1.1.000</nrRecibo></recibo></retornoEvento></eSocial>`
  const r = lerRetornoDownload(
    `<s:Envelope><s:Body><SolicitarDownloadEventosPorIdResponse><SolicitarDownloadEventosPorIdResult>` +
      `<eSocial xmlns="http://www.esocial.gov.br/schema/download/solicitacao/retorno/v1_0_0"><download>` +
      `<status><cdResposta>201</cdResposta><descResposta>Consulta realizada com sucesso.</descResposta></status>` +
      `<retornoSolicDownloadEvts><arquivos>` +
      `<arquivo><status><cdResposta>201</cdResposta><descResposta>Evento encontrado.</descResposta></status><evt Id="ID1">${evento}</evt><rec nrRec="1.1.000">${recibo}</rec></arquivo>` +
      `<arquivo><status><cdResposta>202</cdResposta><descResposta>Evento não encontrado.</descResposta></status></arquivo>` +
      `</arquivos></retornoSolicDownloadEvts></download></eSocial>` +
      `</SolicitarDownloadEventosPorIdResult></SolicitarDownloadEventosPorIdResponse></s:Body></s:Envelope>`
  )
  assert.equal(r.cdResposta, 201)
  assert.equal(r.arquivos.length, 2)
  assert.equal(r.arquivos[0].id, "ID1")
  assert.equal(r.arquivos[0].nrRec, "1.1.000")
  assert.equal(r.arquivos[0].cdResposta, 201)
  assert.ok(r.arquivos[0].xml?.includes("<nrRecibo>1.1.000</nrRecibo>"))
  assert.equal(tipoDoEvento(r.arquivos[0].xml), "S-2240")
  assert.equal(r.arquivos[1].cdResposta, 202)
  assert.equal(r.arquivos[1].xml, null)
})
