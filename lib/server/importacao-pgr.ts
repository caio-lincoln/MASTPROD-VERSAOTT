import "server-only"
import { HttpError } from "@/lib/server/access"
import { query, queryOne, withTransaction } from "@/lib/server/db"
import { criarDocumento } from "@/lib/server/documentos"
import { cargosDaEmpresa, listarGhes, mapaCargoGhe, salvarGhe } from "@/lib/server/ghe"
import { ambientesFaltando, chave, chaveRisco, descricaoRisco, mesmaEmpresa, pendenciasGhe, textoMedicoes, textoPlano, type DadosPgr } from "@/lib/importacao/pgr"

/** O que a empresa já tem: a tela marca o que não será gravado de novo. */
export async function contextoImportacao(empresaId: string) {
  const [empresa, cargos, ghes, ambientes, responsaveis, epis, riscos, rascunho] = await Promise.all([
    queryOne<{ razao_social: string; cnpj: string }>("SELECT razao_social, cnpj FROM empresas WHERE id = $1", [empresaId]),
    cargosDaEmpresa(empresaId),
    listarGhes(empresaId),
    query<{ nome: string; dsc_setor: string }>("SELECT nome, dsc_setor FROM ambientes_trabalho WHERE empresa_id = $1", [empresaId]),
    query<{ cpf: string }>("SELECT cpf FROM responsaveis_registros_ambientais WHERE empresa_id = $1", [empresaId]),
    query<{ nome: string }>("SELECT nome FROM epis WHERE empresa_id = $1", [empresaId]),
    query<{ nome_risco: string; setor: string | null; descricao: string | null }>("SELECT nome_risco, setor, descricao FROM riscos_ocupacionais WHERE empresa_id = $1", [empresaId]),
    queryOne("SELECT 1 FROM documentos_sst WHERE empresa_id = $1 AND tipo = 'pgr' AND status = 'rascunho'", [empresaId]),
  ])
  return {
    empresa,
    cargos,
    ghes: ghes.map((g) => ({ nome: g.nome, cargos: g.cargos, ativo: g.ativo })),
    ambientes: ambientes.flatMap((a) => [a.nome, a.dsc_setor]),
    responsaveis: responsaveis.map((r) => r.cpf),
    epis: epis.map((e) => e.nome),
    riscos: riscos.map((r) => chaveRisco(r.nome_risco, r.setor, r.descricao)),
    temRascunho: !!rascunho,
  }
}

export type ContextoImportacao = Awaited<ReturnType<typeof contextoImportacao>>

interface Contagem {
  criados: number
  existentes: number
}

/**
 * Grava a importação revisada. Tudo ou nada: um erro desfaz o conjunto inteiro.
 * O que já existe é mantido como está, então repetir a importação não duplica nem sobrescreve.
 */
export async function gravarImportacao(userId: string, empresaId: string, d: DadosPgr) {
  return withTransaction(async (db) => {
    // A trava evita que dois envios ao mesmo tempo gravem em dobro
    const { rows: [empresa] } = await db.query("SELECT cnpj FROM empresas WHERE id = $1 FOR UPDATE", [empresaId])
    if (!empresa) throw new HttpError(404, "Empresa não encontrada.")
    if (!mesmaEmpresa(empresa.cnpj, d.empresa.cnpj)) throw new HttpError(422, `O PGR é do CNPJ ${d.empresa.cnpj}, diferente do CNPJ desta empresa.`)

    const conta = (): Contagem => ({ criados: 0, existentes: 0 })
    const total = { responsaveis: conta(), ambientes: conta(), epis: conta(), ghes: { ...conta(), inativos: 0 }, riscos: conta() }

    // Responsáveis: o importado do eSocial chega sem nome e sem conselho; completa só o que falta
    const responsavelIds: string[] = []
    for (const r of d.responsaveis.filter((x) => x.incluir)) {
      const { rows: [linha] } = await db.query(
        `INSERT INTO responsaveis_registros_ambientais AS t (empresa_id, nome, cpf, ide_oc, dsc_oc, nr_oc, uf_oc)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT (empresa_id, cpf) DO UPDATE SET
           nome = CASE WHEN t.nome LIKE 'Responsável CPF%' THEN EXCLUDED.nome ELSE t.nome END,
           ide_oc = COALESCE(t.ide_oc, EXCLUDED.ide_oc), dsc_oc = COALESCE(t.dsc_oc, EXCLUDED.dsc_oc),
           nr_oc = COALESCE(t.nr_oc, EXCLUDED.nr_oc), uf_oc = COALESCE(t.uf_oc, EXCLUDED.uf_oc)
         RETURNING id, (xmax = 0) AS novo`,
        [empresaId, r.nome, r.cpf, r.ide_oc ?? null, r.ide_oc === "9" ? r.dsc_oc : null, r.nr_oc, r.uf_oc]
      )
      if (!responsavelIds.includes(linha.id)) responsavelIds.push(linha.id)
      total.responsaveis[linha.novo ? "criados" : "existentes"]++
    }

    const { rows: ambientes } = await db.query("SELECT id, nome, dsc_setor FROM ambientes_trabalho WHERE empresa_id = $1", [empresaId])
    const faltando = ambientesFaltando(d, ambientes.flatMap((a) => [a.nome, a.dsc_setor]))
    if (faltando.length) throw new HttpError(422, `GHE com ambiente que não será gravado: ${faltando.join(", ")}.`)
    const ambienteId = new Map<string, string>()
    for (const a of ambientes) ambienteId.set(chave(a.dsc_setor), a.id)
    for (const a of ambientes) ambienteId.set(chave(a.nome), a.id)
    for (const a of d.ambientes.filter((x) => x.incluir)) {
      const existente = ambienteId.get(chave(a.nome)) ?? ambienteId.get(chave(a.dsc_setor))
      if (existente) {
        ambienteId.set(chave(a.nome), existente)
        total.ambientes.existentes++
        continue
      }
      const { rows: [linha] } = await db.query(
        "INSERT INTO ambientes_trabalho (empresa_id, nome, local_amb, dsc_setor, tp_insc, nr_insc) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id",
        [empresaId, a.nome, a.local_amb, a.dsc_setor, a.tp_insc, a.nr_insc.replace(/[^0-9A-Za-z]/g, "").toUpperCase()]
      )
      ambienteId.set(chave(a.nome), linha.id)
      total.ambientes.criados++
    }

    const { rows: episAtuais } = await db.query("SELECT nome FROM epis WHERE empresa_id = $1", [empresaId])
    const epis = new Set(episAtuais.map((e) => chave(e.nome)))
    for (const e of d.epis.filter((x) => x.incluir)) {
      if (epis.has(chave(e.nome))) {
        total.epis.existentes++
        continue
      }
      await db.query("INSERT INTO epis (empresa_id, nome, certificado_aprovacao) VALUES ($1,$2,$3)", [empresaId, e.nome, e.certificado_aprovacao])
      epis.add(chave(e.nome))
      total.epis.criados++
    }

    const atuais = await listarGhes(empresaId, false, db)
    const nomes = new Set(atuais.map((g) => chave(g.nome)))
    const donos = new Map([...mapaCargoGhe(atuais)].map(([c, g]) => [c, g.nome]))
    for (const g of d.ghes.filter((x) => x.incluir)) {
      if (nomes.has(chave(g.nome))) {
        total.ghes.existentes++
        continue
      }
      // Com pendência entra inativo: não é usado no S-2240 até ser completado na tela de GHE
      const ativo = !pendenciasGhe(g, (c) => donos.get(chave(c)), responsavelIds.length > 0).length
      await salvarGhe(
        empresaId,
        { nome: g.nome, descricao: d.fonte ? `Importado de ${d.fonte}` : null, ambienteId: ambienteId.get(chave(g.ambiente))!, dscAtivDes: g.dscAtivDes, obsCompl: g.obsCompl, cargos: g.cargos, responsavelIds, agentes: g.agentes, ativo },
        db
      )
      nomes.add(chave(g.nome))
      if (ativo) for (const c of g.cargos) donos.set(chave(c), g.nome)
      else total.ghes.inativos++
      total.ghes.criados++
    }

    const { rows: riscosAtuais } = await db.query("SELECT nome_risco, setor, descricao FROM riscos_ocupacionais WHERE empresa_id = $1", [empresaId])
    const riscos = new Set(riscosAtuais.map((r) => chaveRisco(r.nome_risco, r.setor, r.descricao)))
    for (const r of d.riscos.filter((x) => x.incluir)) {
      const descricao = descricaoRisco(r)
      const k = chaveRisco(r.nome_risco, r.setor, descricao)
      if (riscos.has(k)) {
        total.riscos.existentes++
        continue
      }
      await db.query(
        `INSERT INTO riscos_ocupacionais (empresa_id, nome_risco, severidade, tipo, probabilidade, descricao, fonte_geradora,
                consequencias, setor, medidas_controle, data_identificacao, responsavel, cod_agente_nocivo)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,COALESCE($11::date, CURRENT_DATE),$12,$13)`,
        [empresaId, r.nome_risco, r.severidade, r.tipo, r.probabilidade, descricao, r.fonte_geradora, r.consequencias, r.setor, r.medidas_controle, r.data_identificacao || null, r.responsavel, r.cod_agente_nocivo || null]
      )
      riscos.add(k)
      total.riscos.criados++
    }

    // Plano de ação e medições não têm cadastro próprio: vão para o rascunho do PGR
    let documentoId: string | null = null
    const { rows: rascunho } = await db.query("SELECT 1 FROM documentos_sst WHERE empresa_id = $1 AND tipo = 'pgr' AND status = 'rascunho'", [empresaId])
    if (d.criar_rascunho && !rascunho.length) {
      const novas = [
        { titulo: "Plano de ação", texto: textoPlano(d) },
        { titulo: "Avaliações quantitativas", texto: textoMedicoes(d) },
      ].filter((s) => s.texto)
      const doc = await criarDocumento(userId, empresaId, "pgr", {
        db,
        ajustarSecoes: (secoes) => {
          const saida = secoes.map((s) => ({ ...s }))
          for (const n of novas) {
            const atual = saida.find((s) => s.titulo === n.titulo)
            if (atual) atual.texto = n.texto
            else saida.push(n)
          }
          return saida
        },
      })
      documentoId = doc?.id ?? null
    }
    return { total, documentoId }
  })
}

export type ResultadoImportacao = Awaited<ReturnType<typeof gravarImportacao>>
