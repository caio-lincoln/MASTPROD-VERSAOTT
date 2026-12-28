import "server-only"
import { query } from "./db"
import type { CadastrosBase } from "@/lib/pendencias"

/** Quantidade de cada cadastro da empresa. */
export async function cadastrosBase(empresaId: string): Promise<CadastrosBase> {
  const [r] = await query<CadastrosBase>(
    `SELECT (SELECT count(*) FROM ambientes_trabalho WHERE empresa_id = $1 AND ativo)::int AS ambientes,
            (SELECT count(*) FROM responsaveis_registros_ambientais WHERE empresa_id = $1 AND ativo)::int AS responsaveis,
            (SELECT count(*) FROM ghes WHERE empresa_id = $1 AND ativo)::int AS ghes,
            (SELECT count(*) FROM riscos_ocupacionais WHERE empresa_id = $1 AND status = 'ativo')::int AS riscos,
            (SELECT count(*) FROM medicos WHERE empresa_id = $1 AND ativo)::int AS medicos,
            (SELECT count(*) FROM medicos WHERE empresa_id = $1 AND ativo AND coordenador_pcmso)::int AS coordenadores,
            (SELECT count(*) FROM treinamentos WHERE empresa_id = $1 AND status <> 'cancelado')::int AS treinamentos,
            (SELECT count(*) FROM epis WHERE empresa_id = $1 AND status = 'ativo')::int AS epis`,
    [empresaId]
  )
  return r
}

export interface EventoRecente {
  id: string
  tipo_evento: string
  status: string
  quando: string
  nome: string | null
}

/** Últimos eventos gerados ou enviados pela plataforma (o histórico importado fica de fora). */
export function eventosRecentes(empresaId: string, limite = 6): Promise<EventoRecente[]> {
  return query<EventoRecente>(
    `SELECT ev.id, ev.tipo_evento, ev.status, coalesce(ev.updated_at, ev.created_at) AS quando, f.nome
       FROM esocial_eventos ev LEFT JOIN funcionarios f ON f.id = ev.funcionario_id
      WHERE ev.empresa_id = $1 AND ev.origem <> 'esocial'
      ORDER BY coalesce(ev.updated_at, ev.created_at) DESC LIMIT $2`,
    [empresaId, limite]
  )
}
