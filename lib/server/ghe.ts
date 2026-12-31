import "server-only"
import { getPool, query, queryOne, type Conexao } from "@/lib/server/db"
import { HttpError } from "@/lib/server/access"
import type { S2240Input } from "@/lib/esocial/server/s2240"

/**
 * GHE (grupo homogêneo de exposição): condição de trabalho comum a um conjunto de cargos.
 * Os agentes ficam no formato de entrada do S-2240, para o lote usar o GHE como modelo.
 */

export type AgenteGhe = S2240Input["agentes"][number]

export interface Ghe {
  id: string
  nome: string
  descricao: string | null
  ambienteId: string
  dscAtivDes: string
  obsCompl: string | null
  cargos: string[]
  responsavelIds: string[]
  agentes: AgenteGhe[]
  ativo: boolean
}

export interface GheInput extends Omit<Ghe, "id"> {
  id?: string | null
}

const AUSENCIA = "09.01.001"
const COD_AGENTE = /^\d{2}\.\d{2}\.\d{3}$/

/** Chave de comparação de cargos: sem acento, caixa e espaços repetidos. */
export const chaveCargo = (c: string | null | undefined) =>
  (c ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toLowerCase()

const deLinha = (r: any): Ghe => ({
  id: r.id,
  nome: r.nome,
  descricao: r.descricao,
  ambienteId: r.ambiente_id,
  dscAtivDes: r.dsc_ativ_des,
  obsCompl: r.obs_compl,
  cargos: r.cargos ?? [],
  responsavelIds: r.responsavel_ids ?? [],
  agentes: r.agentes ?? [],
  ativo: r.ativo,
})

export async function listarGhes(empresaId: string, somenteAtivos = false, db: Conexao = getPool()): Promise<Ghe[]> {
  const { rows } = await db.query(
    `SELECT * FROM ghes WHERE empresa_id = $1 ${somenteAtivos ? "AND ativo" : ""} ORDER BY nome`,
    [empresaId]
  )
  return rows.map(deLinha)
}

/** Cargos dos vínculos ativos da empresa, com quantos trabalhadores há em cada um. */
export async function cargosDaEmpresa(empresaId: string) {
  const rows = await query<{ cargo: string; total: string }>(
    `SELECT COALESCE(NULLIF(trim(v.cargo), ''), NULLIF(trim(f.cargo), '')) AS cargo, count(*) AS total
       FROM funcionario_vinculos v
       JOIN funcionarios f ON f.id = v.funcionario_id AND f.status <> 'cancelado'
      WHERE v.empresa_id = $1 AND v.status = 'ativo'
      GROUP BY 1
      ORDER BY 2 DESC, 1`,
    [empresaId]
  )
  return rows.filter((r) => r.cargo).map((r) => ({ cargo: r.cargo, total: Number(r.total) }))
}

/** GHE de cada cargo (chave normalizada). Um cargo em dois GHEs ativos é recusado ao salvar. */
export function mapaCargoGhe(ghes: Ghe[]) {
  const mapa = new Map<string, Ghe>()
  for (const g of ghes) if (g.ativo) for (const c of g.cargos) mapa.set(chaveCargo(c), g)
  return mapa
}

function validar(g: GheInput): string[] {
  const erros: string[] = []
  if (!g.nome?.trim()) erros.push("Informe o nome do GHE.")
  if (!g.ambienteId) erros.push("Escolha o ambiente de trabalho.")
  if (!g.dscAtivDes?.trim()) erros.push("Descreva as atividades.")
  if ((g.dscAtivDes ?? "").length > 999) erros.push("Atividades: no máximo 999 caracteres.")
  if (!Array.isArray(g.agentes) || !g.agentes.length) erros.push("Informe ao menos um agente (ou 09.01.001, sem agente nocivo).")
  const codigos = (g.agentes ?? []).map((a) => a.codAgNoc)
  if (codigos.some((c) => !COD_AGENTE.test(c ?? ""))) erros.push("Há agente sem código válido da Tabela 24.")
  if (codigos.includes(AUSENCIA) && codigos.length > 1) erros.push("09.01.001 (sem agente nocivo) não pode vir junto de outros agentes.")
  if (new Set(codigos).size !== codigos.length) erros.push("Há agente repetido.")
  if (g.ativo && !g.responsavelIds?.length) erros.push("Escolha ao menos um responsável técnico (o S-2240 exige).")
  return erros
}

/** `db`: conexão de uma transação aberta, quando o GHE é gravado junto com outros cadastros. */
export async function salvarGhe(empresaId: string, g: GheInput, db: Conexao = getPool()): Promise<Ghe> {
  const erros = validar(g)
  if (erros.length) throw new HttpError(422, erros.join("\n"))

  const queryOne = async (sql: string, params: unknown[]) => (await db.query(sql, params)).rows[0] ?? null
  const amb = await queryOne("SELECT 1 FROM ambientes_trabalho WHERE id = $1 AND empresa_id = $2", [g.ambienteId, empresaId])
  if (!amb) throw new HttpError(400, "Ambiente não encontrado nesta empresa.")
  const responsavelIds = [...new Set(g.responsavelIds ?? [])]
  if (responsavelIds.length) {
    const ok = await queryOne(
      "SELECT count(*) AS n FROM responsaveis_registros_ambientais WHERE empresa_id = $1 AND id = ANY($2::uuid[])",
      [empresaId, responsavelIds]
    )
    if (Number(ok?.n) !== responsavelIds.length) throw new HttpError(400, "Responsável não encontrado nesta empresa.")
  }

  // Mesmo cargo em dois GHEs ativos deixaria o lote sem saber qual usar
  const cargos = [...new Map((g.cargos ?? []).filter((c) => c?.trim()).map((c) => [chaveCargo(c), c.trim()])).values()]
  if (g.ativo && cargos.length) {
    const outros = (await listarGhes(empresaId, true, db)).filter((x) => x.id !== g.id)
    const ocupado = mapaCargoGhe(outros)
    const repetidos = cargos.filter((c) => ocupado.has(chaveCargo(c))).map((c) => `${c} (${ocupado.get(chaveCargo(c))!.nome})`)
    if (repetidos.length) throw new HttpError(422, `Cargo já está em outro GHE: ${repetidos.join(", ")}.`)
  }

  const valores = [
    g.nome.trim(),
    g.descricao?.trim() || null,
    g.ambienteId,
    g.dscAtivDes.trim(),
    g.obsCompl?.trim() || null,
    cargos,
    responsavelIds,
    JSON.stringify(g.agentes),
    g.ativo,
  ]
  try {
    const row = g.id
      ? await queryOne(
          `UPDATE ghes SET nome=$1, descricao=$2, ambiente_id=$3, dsc_ativ_des=$4, obs_compl=$5, cargos=$6,
                  responsavel_ids=$7, agentes=$8::jsonb, ativo=$9
            WHERE id=$10 AND empresa_id=$11 RETURNING *`,
          [...valores, g.id, empresaId]
        )
      : await queryOne(
          `INSERT INTO ghes (nome, descricao, ambiente_id, dsc_ativ_des, obs_compl, cargos, responsavel_ids, agentes, ativo, empresa_id)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10) RETURNING *`,
          [...valores, empresaId]
        )
    if (!row) throw new HttpError(404, "GHE não encontrado.")
    return deLinha(row)
  } catch (err: any) {
    if (err?.code === "23505") throw new HttpError(422, "Já existe um GHE com este nome.")
    throw err
  }
}

export async function excluirGhe(empresaId: string, id: string) {
  const r = await queryOne("DELETE FROM ghes WHERE id = $1 AND empresa_id = $2 RETURNING id", [id, empresaId])
  if (!r) throw new HttpError(404, "GHE não encontrado.")
}

/** Dados de entrada do S-2240 a partir do GHE (mesmo formato de exposicaoComoModelo). */
export function gheComoModelo(g: Ghe) {
  return {
    ambienteId: g.ambienteId,
    dscAtivDes: g.dscAtivDes,
    obsCompl: g.obsCompl,
    responsavelIds: g.responsavelIds,
    agentes: g.agentes,
  }
}
