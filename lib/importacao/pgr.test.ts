import { test } from "node:test"
import assert from "node:assert/strict"
import { ambientesFaltando, chaveRisco, descricaoRisco, lerPgr, mesmaEmpresa, pendenciasGhe } from "./pgr.ts"

const arquivo = () => ({
  documento: {},
  empresa: { razao_social: "Padaria", cnpj: "11222333000181" },
  ambientes: [{ nome: "Produção", dsc_setor: "Produção", nr_insc: "11222333000181" }],
  ghes: [{ nome: "Forneiro", cargos: ["Forneiro"], ambiente: "producao", dscAtivDes: "Operar forno", agentes: [{ codAgNoc: "02.01.001", tpAval: "1", intConc: 82, unMed: 4, tecMedicao: "NHO 01" }] }],
  riscos: [{ cargo: "Forneiro", setor: "Produção", nome_risco: "Ruído" }],
})
const ler = (j: unknown) => {
  const r = lerPgr(j)
  assert.ok(r.dados, r.erros?.join())
  return r.dados
}
const livre = () => undefined

test("arquivo inválido devolve o caminho do campo", () => {
  assert.match(lerPgr({ ...arquivo(), ghes: [{ nome: "" }] }).erros!.join("\n"), /ghes › item 1 › nome/)
  assert.ok(lerPgr("texto").erros)
})

test("GHE sem EPC e EPI informados fica pendente; completo não", () => {
  const g = ler(arquivo()).ghes[0]
  assert.match(pendenciasGhe(g, livre, true)[0], /falta EPC, EPI/)
  g.agentes[0] = { ...g.agentes[0], utilizEPC: "1", utilizEPI: "1" }
  assert.deepEqual(pendenciasGhe(g, livre, true), [])
  assert.equal(pendenciasGhe(g, livre, false).length, 1)
  assert.match(pendenciasGhe(g, () => "Outro", true)[0], /já está no GHE Outro/)
})

test("ausência de agente deduzida exige confirmação", () => {
  const g = { ...ler(arquivo()).ghes[0], agentes: ler({ ...arquivo(), ghes: [{ ...arquivo().ghes[0], agentes: [{ codAgNoc: "09.01.001" }] }] }).ghes[0].agentes }
  assert.equal(pendenciasGhe({ ...g, ausencia_deduzida: true }, livre, true).length, 1)
  assert.equal(pendenciasGhe({ ...g, ausencia_deduzida: false }, livre, true).length, 0)
})

test("empresa: aceita filial, recusa outra raiz", () => {
  assert.ok(mesmaEmpresa("11.222.333/0001-81", "11222333000262"))
  assert.ok(!mesmaEmpresa("11222333000181", "99222333000181"))
})

test("ambiente desmarcado e ausente do cadastro é apontado", () => {
  const d = ler(arquivo())
  assert.deepEqual(ambientesFaltando(d, []), [])
  d.ambientes[0].incluir = false
  assert.deepEqual(ambientesFaltando(d, []), ["producao"])
  assert.deepEqual(ambientesFaltando(d, ["PRODUÇÃO"]), [])
})

test("o mesmo risco é reconhecido pelo que foi gravado, e separado por cargo", () => {
  const r = ler(arquivo()).riscos[0]
  assert.equal(chaveRisco("ruido", "produção", descricaoRisco(r)), chaveRisco(r.nome_risco, r.setor, descricaoRisco(r)))
  assert.notEqual(chaveRisco("Ruído", "Produção", descricaoRisco({ ...r, cargo: "Auxiliar" })), chaveRisco("Ruído", "Produção", descricaoRisco(r)))
})
