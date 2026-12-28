import "server-only"
import { query } from "./db"

/** Números do painel por empresa (funcionários, pendências de S-2240, eventos e certificado). */
export interface LinhaEmpresa {
  id: string
  razao_social: string
  cnpj: string
  ativos: number
  vinculos: number
  sem_s2240: number
  prontos: number
  aguardando: number
  com_erro: number
  processados: number
  cert_valido_ate: string | null
  cert_vencido_em: string | null
}

/** ids = null: todas as empresas (admin). */
export function painelEmpresas(ids: string[] | null): Promise<LinhaEmpresa[]> {
  return query<LinhaEmpresa>(
    `SELECT e.id, e.razao_social, e.cnpj,
            (SELECT count(*) FROM funcionarios f WHERE f.empresa_id = e.id AND f.status = 'ativo')::int AS ativos,
            (SELECT count(*) FROM funcionario_vinculos v WHERE v.empresa_id = e.id AND v.status = 'ativo')::int AS vinculos,
            (SELECT count(*) FROM funcionario_vinculos v
              WHERE v.empresa_id = e.id AND v.status = 'ativo' AND v.matricula IS NOT NULL
                AND NOT EXISTS (SELECT 1 FROM esocial_eventos ev
                                 WHERE ev.funcionario_id = v.funcionario_id AND ev.tipo_evento = 'S-2240' AND ev.status <> 'excluido'
                                   AND position('<matricula>' || v.matricula || '</matricula>' IN coalesce(ev.xml_envio, '')) > 0))::int AS sem_s2240,
            (SELECT count(*) FROM esocial_eventos ev WHERE ev.empresa_id = e.id AND ev.origem <> 'esocial' AND ev.status IN ('pendente', 'rascunho', 'validado'))::int AS prontos,
            (SELECT count(*) FROM esocial_eventos ev WHERE ev.empresa_id = e.id AND ev.status IN ('enviado', 'processando'))::int AS aguardando,
            (SELECT count(*) FROM esocial_eventos ev WHERE ev.empresa_id = e.id AND ev.status IN ('erro', 'rejeitado'))::int AS com_erro,
            (SELECT count(*) FROM esocial_eventos ev WHERE ev.empresa_id = e.id AND ev.origem <> 'esocial' AND ev.status = 'processado')::int AS processados,
            (SELECT max(c.valid_to) FROM company_certificates cc JOIN certificates c ON c.id = cc.certificate_id
              WHERE cc.company_id = e.id AND (c.valid_to IS NULL OR c.valid_to > now())) AS cert_valido_ate,
            (SELECT max(c.valid_to) FROM company_certificates cc JOIN certificates c ON c.id = cc.certificate_id
              WHERE cc.company_id = e.id) AS cert_vencido_em
       FROM empresas e
      WHERE $1::uuid[] IS NULL OR e.id = ANY($1::uuid[])
      ORDER BY e.razao_social`,
    [ids]
  )
}
