import { test } from "node:test"
import assert from "node:assert/strict"
import { existsSync } from "node:fs"
import { GRUPOS, hrefDe, localizar, telasDoGrupo } from "./navegacao.ts"

const ID = "11111111-1111-4111-8111-111111111111"

test("toda tela do menu existe no projeto", () => {
  for (const g of GRUPOS) {
    for (const i of [...g.itens, ...(g.atalhos?.itens ?? [])]) {
      const caminho = i.destino.split("?")[0]
      const pasta = caminho.startsWith("/")
        ? `app${caminho}`
        : `app/empresa/[empresaId]/${caminho.replace(/^documentos\/.+/, "documentos/[tipo]")}`
      assert.ok(existsSync(`${pasta}/page.tsx`), `${i.label}: ${pasta}`)
    }
  }
})

test("itens da empresa precisam de uma empresa escolhida", () => {
  assert.equal(hrefDe("ghe", null), null)
  assert.equal(hrefDe("ghe", ID), `/empresa/${ID}/ghe`)
  assert.equal(hrefDe("", ID), `/empresa/${ID}`)
  assert.equal(hrefDe("/dashboard", null), "/dashboard")
})

test("localiza a área e a tela a partir do endereço", () => {
  assert.equal(localizar(`/empresa/${ID}`).item?.label, "Visão geral")
  assert.equal(localizar(`/empresa/${ID}/ghe`).grupo?.id, "riscos")
  assert.equal(localizar(`/empresa/${ID}/documentos/pgr/abc`).item?.destino, "documentos")
  assert.equal(localizar("/dashboard").item?.label, "Todas as empresas")
  assert.equal(localizar("/dashboard/settings").item?.destino, "/dashboard/settings")
  assert.equal(localizar("/dashboard/inexistente").item, null)
})

test("abas: sem filtros e sem Usuários para quem não é administrador", () => {
  const esocial = GRUPOS.find((g) => g.id === "esocial")!
  assert.deepEqual(telasDoGrupo(esocial, true).map((i) => i.destino), ["eventos", "relatorios"])
  const adm = GRUPOS.find((g) => g.id === "administracao")!
  assert.ok(!telasDoGrupo(adm, false).some((i) => i.label === "Usuários"))
})
