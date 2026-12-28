import "server-only"
import { query } from "./db"
import { MESES_VALIDADE_TOXICOLOGICO } from "@/lib/esocial/events/S-2221"

/**
 * Vencimentos de SST de uma empresa, calculados na hora a partir dos cadastros:
 *  - ASO: data do próximo exame informada no ASO ou, sem ela, 1 ano após o último ASO
 *    (demissional não conta). Funcionário ativo sem nenhum ASO entra como "sem ASO".
 *  - Exame toxicológico (S-2221): 30 meses após o último exame, para quem já fez algum.
 *  - Treinamentos: validade do certificado; vale o mais recente de cada título por funcionário.
 *  - EPIs: validade do CA e estoque abaixo do mínimo.
 */

export const DIAS_ATENCAO = 30

export type Situacao = "vencido" | "atencao" | "sem_registro"

export interface ItemAlerta {
  categoria: "aso" | "toxicologico" | "treinamento" | "epi_ca" | "epi_estoque"
  situacao: Situacao
  titulo: string
  detalhe: string
  /** Data do vencimento (AAAA-MM-DD), quando houver */
  vence_em: string | null
}

export interface ResumoAlertas {
  itens: ItemAlerta[]
  vencidos: number
  atencao: number
  semRegistro: number
}

export async function alertasEmpresa(empresaId: string): Promise<ResumoAlertas> {
  const limite = `${DIAS_ATENCAO} days`
  const [asos, tox, treinos, epis] = await Promise.all([
    query<{ nome: string; dt_aso: string | null; vence_em: string | null }>(
      `SELECT f.nome, a.dt_aso::text, a.vence_em::text
         FROM funcionarios f
         LEFT JOIN LATERAL (
           SELECT dt_aso, coalesce(dt_proximo_exame, (dt_aso + interval '1 year')::date) AS vence_em
             FROM asos WHERE funcionario_id = f.id AND tp_exame_ocup <> '9'
            ORDER BY dt_aso DESC LIMIT 1
         ) a ON TRUE
        WHERE f.empresa_id = $1 AND f.status = 'ativo'
          AND (a.vence_em IS NULL OR a.vence_em <= current_date + $2::interval)
        ORDER BY a.vence_em NULLS LAST, f.nome`,
      [empresaId, limite]
    ),
    query<{ nome: string; dt_exame: string; vence_em: string }>(
      `SELECT f.nome, t.dt_exame::text, t.vence_em::text
         FROM funcionarios f
         JOIN LATERAL (
           SELECT dt_exame, (dt_exame + make_interval(months => $3))::date AS vence_em
             FROM toxicologicos WHERE funcionario_id = f.id
            ORDER BY dt_exame DESC LIMIT 1
         ) t ON TRUE
        WHERE f.empresa_id = $1 AND f.status = 'ativo' AND t.vence_em <= current_date + $2::interval
        ORDER BY t.vence_em, f.nome`,
      [empresaId, limite, MESES_VALIDADE_TOXICOLOGICO]
    ),
    query<{ nome: string | null; titulo: string; vence_em: string }>(
      `SELECT DISTINCT ON (t.funcionario_id, lower(t.titulo)) f.nome, t.titulo, t.validade::text AS vence_em
         FROM treinamentos t
         LEFT JOIN funcionarios f ON f.id = t.funcionario_id
        WHERE t.empresa_id = $1 AND t.validade IS NOT NULL AND t.status <> 'cancelado'
          AND (f.id IS NULL OR f.status = 'ativo')
        ORDER BY t.funcionario_id, lower(t.titulo), t.validade DESC`,
      [empresaId]
    ),
    query<{ nome: string; ca: string | null; validade: string | null; qtd_estoque: number; qtd_minima: number }>(
      `SELECT nome, certificado_aprovacao AS ca, validade::text, qtd_estoque, qtd_minima
         FROM epis
        WHERE empresa_id = $1 AND status = 'ativo'
          AND ((validade IS NOT NULL AND validade <= current_date + $2::interval) OR qtd_estoque < qtd_minima)
        ORDER BY validade NULLS LAST, nome`,
      [empresaId, limite]
    ),
  ])

  const hoje = new Date().toISOString().slice(0, 10)
  const situacao = (vence: string): Situacao => (vence < hoje ? "vencido" : "atencao")
  const itens: ItemAlerta[] = []

  for (const a of asos) {
    itens.push(
      a.vence_em
        ? { categoria: "aso", situacao: situacao(a.vence_em), titulo: a.nome, detalhe: `Último ASO em ${br(a.dt_aso)}`, vence_em: a.vence_em }
        : { categoria: "aso", situacao: "sem_registro", titulo: a.nome, detalhe: "Nenhum ASO registrado", vence_em: null }
    )
  }
  for (const t of tox) {
    itens.push({ categoria: "toxicologico", situacao: situacao(t.vence_em), titulo: t.nome, detalhe: `Último exame em ${br(t.dt_exame)}`, vence_em: t.vence_em })
  }
  for (const t of treinos) {
    if (t.vence_em > somarDias(hoje, DIAS_ATENCAO)) continue
    itens.push({ categoria: "treinamento", situacao: situacao(t.vence_em), titulo: t.titulo, detalhe: t.nome ?? "Turma sem funcionário", vence_em: t.vence_em })
  }
  for (const e of epis) {
    if (e.validade && e.validade <= somarDias(hoje, DIAS_ATENCAO)) {
      itens.push({ categoria: "epi_ca", situacao: situacao(e.validade), titulo: e.nome, detalhe: e.ca ? `CA ${e.ca}` : "Sem número de CA", vence_em: e.validade })
    }
    if (e.qtd_estoque < e.qtd_minima) {
      itens.push({ categoria: "epi_estoque", situacao: "atencao", titulo: e.nome, detalhe: `Estoque ${e.qtd_estoque} (mínimo ${e.qtd_minima})`, vence_em: null })
    }
  }

  return {
    itens,
    vencidos: itens.filter((i) => i.situacao === "vencido").length,
    atencao: itens.filter((i) => i.situacao === "atencao").length,
    semRegistro: itens.filter((i) => i.situacao === "sem_registro").length,
  }
}

const br = (d: string | null) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "—")

function somarDias(iso: string, dias: number) {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + dias)
  return d.toISOString().slice(0, 10)
}
