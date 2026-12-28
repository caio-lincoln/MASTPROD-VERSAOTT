import { test } from "node:test"
import assert from "node:assert/strict"
import { montarPendencias } from "./pendencias.ts"

const AGORA = Date.parse("2026-12-28T12:00:00Z")
const emDia = { ativos: 10, sem_s2240: 0, prontos: 0, aguardando: 0, com_erro: 0, cert_valido_ate: "2027-12-01T00:00:00Z", cert_vencido_em: "2027-12-01T00:00:00Z" }
const base = { ambientes: 1, responsaveis: 1, coordenadores: 1 }
const ids = (...a: Parameters<typeof montarPendencias>) => montarPendencias(...a).map((p) => p.id)

test("empresa em dia não tem pendência", () => {
  assert.deepEqual(ids(emDia, [], [{ sigla: "PGR", situacao: "emitido" }], base, AGORA), [])
})

test("do mais grave para o menos grave", () => {
  const e = { ...emDia, prontos: 2, sem_s2240: 3, com_erro: 1 }
  assert.deepEqual(ids(e, [{ categoria: "treinamento", situacao: "vencido" }], [], base, AGORA), ["erros", "treinamento-vencido", "s2240", "prontos"])
})

test("certificado: ausente é crítico, perto de vencer é atenção", () => {
  const sem = montarPendencias({ ...emDia, cert_valido_ate: null, cert_vencido_em: null }, [], [], base, AGORA)
  assert.equal(sem[0].gravidade, "critica")
  assert.equal(sem[0].titulo, "Sem certificado digital")
  const perto = montarPendencias({ ...emDia, cert_valido_ate: "2026-12-30T00:00:00Z" }, [], [], base, AGORA)
  assert.equal(perto[0].titulo, "Certificado digital vence em 1 dia")
  assert.equal(perto[0].gravidade, "atencao")
})

test("S-2240 sem ambientes leva ao cadastro, não à geração em lote", () => {
  const e = { ...emDia, sem_s2240: 1 }
  assert.equal(montarPendencias(e, [], [], { ...base, ambientes: 0 }, AGORA)[0].destino, "ambientes")
  assert.equal(montarPendencias(e, [], [], base, AGORA)[0].destino, "eventos?novo=lote")
})
