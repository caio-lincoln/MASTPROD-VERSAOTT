import "server-only"
import { query } from "./db"
import { itemDaTabela } from "@/lib/esocial/tabelas"

/*
 * Relatório de eventos de SST de uma empresa: quanto foi gerado, o que o eSocial aceitou ou
 * recusou (e por quê), quais agentes nocivos foram declarados e quem assinou como responsável.
 */

export interface FiltrosRelatorio {
  /** AAAA-MM-DD */
  de?: string | null
  ate?: string | null
  /** "plataforma" = gerados aqui; "todos" = inclui o histórico importado do eSocial */
  origem: "plataforma" | "todos"
  tipo: "todos" | "S-2240" | "S-2220" | "S-2221" | "S-2210" | "S-3000"
}

export interface LinhaRelatorio {
  id: string
  tipo: string
  status: string
  origem: string
  retificacao: boolean
  data: string
  trabalhador: string | null
  matricula: string | null
  inicioCondicao: string | null
  recibo: string | null
  motivo: string | null
  agentes: { codigo: string; descricao: string }[]
  responsaveis: { nome: string; cpf: string; orgao: string | null }[]
}

export interface Relatorio {
  geradoEm: string
  filtros: FiltrosRelatorio
  empresa: { razao_social: string; cnpj: string }
  resumo: {
    total: number
    aceitos: number
    aguardando: number
    recusados: number
    naoEnviados: number
    excluidos: number
    retificados: number
    porTipo: Record<string, number>
  }
  recusados: LinhaRelatorio[]
  agentes: { codigo: string; descricao: string; eventos: number }[]
  responsaveis: { nome: string; cpf: string; orgao: string | null; eventos: number }[]
  linhas: LinhaRelatorio[]
}

const DATA = /^\d{4}-\d{2}-\d{2}$/
const ORGAO: Record<string, string> = { "1": "CRM", "4": "CREA" }

export async function gerarRelatorio(empresaId: string, f: FiltrosRelatorio): Promise<Relatorio> {
  const de = f.de && DATA.test(f.de) ? f.de : null
  const ate = f.ate && DATA.test(f.ate) ? f.ate : null

  const [empresa] = await query<{ razao_social: string; cnpj: string }>("SELECT razao_social, cnpj FROM empresas WHERE id = $1", [empresaId])

  // Data de referência: geração na plataforma; para o histórico importado, o início da condição
  const rows = await query<{
    id: string
    tipo_evento: string
    status: string
    origem: string
    ind_retif: string
    data_ref: string
    nome: string | null
    matricula: string | null
    dt_ini: string | null
    recibo: string | null
    mensagem_erro: string | null
    agentes: { codigo: string; descricao: string | null }[] | null
    responsaveis: { nome: string; cpf: string; ide_oc: string | null; dsc_oc: string | null; nr_oc: string | null; uf_oc: string | null }[] | null
  }>(
    `WITH ev AS (
       SELECT ev.*, x.id AS exposicao_id, x.dt_ini_condicao,
              CASE WHEN ev.origem = 'esocial' THEN COALESCE(x.dt_ini_condicao::timestamptz, ev.created_at) ELSE ev.created_at END AS data_ref
         FROM esocial_eventos ev
         LEFT JOIN exposicoes_trabalhador x ON ev.tipo_evento = 'S-2240' AND x.id = ev.referencia_id
        WHERE ev.empresa_id = $1
          AND ($2::text = 'todos' OR ev.origem <> 'esocial')
          AND ($3::text = 'todos' OR ev.tipo_evento = $3)
     )
     SELECT ev.id, ev.tipo_evento, ev.status, ev.origem, ev.ind_retif, ev.data_ref::text AS data_ref,
            f.nome, substring(ev.xml_envio from '<matricula>([^<]+)</matricula>') AS matricula,
            ev.dt_ini_condicao::text AS dt_ini, ev.recibo, ev.mensagem_erro,
            (SELECT json_agg(json_build_object('codigo', a.cod_ag_noc, 'descricao', a.dsc_ag_noc) ORDER BY a.ordem)
               FROM exposicao_agentes a WHERE a.exposicao_id = ev.exposicao_id) AS agentes,
            (SELECT json_agg(json_build_object('nome', r.nome, 'cpf', r.cpf, 'ide_oc', r.ide_oc, 'dsc_oc', r.dsc_oc, 'nr_oc', r.nr_oc, 'uf_oc', r.uf_oc))
               FROM exposicao_responsaveis er JOIN responsaveis_registros_ambientais r ON r.id = er.responsavel_id
              WHERE er.exposicao_id = ev.exposicao_id) AS responsaveis
       FROM ev
       LEFT JOIN funcionarios f ON f.id = ev.funcionario_id
      WHERE ($4::date IS NULL OR ev.data_ref >= $4::date)
        AND ($5::date IS NULL OR ev.data_ref < $5::date + 1)
      ORDER BY ev.data_ref DESC, f.nome`,
    [empresaId, f.origem, f.tipo, de, ate]
  )

  const mascararCpf = (c: string) => {
    const d = String(c ?? "").replace(/\D/g, "")
    return d.length === 11 ? `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**` : c
  }

  const linhas: LinhaRelatorio[] = rows.map((r) => ({
    id: r.id,
    tipo: r.tipo_evento,
    status: r.status,
    origem: r.origem,
    retificacao: r.ind_retif === "2",
    data: r.data_ref,
    trabalhador: r.nome,
    matricula: r.matricula,
    inicioCondicao: r.dt_ini,
    recibo: r.recibo,
    motivo: r.mensagem_erro,
    agentes: (r.agentes ?? []).map((a) => ({
      codigo: a.codigo,
      descricao: itemDaTabela("24", a.codigo)?.descricao ?? a.descricao ?? "",
    })),
    responsaveis: (r.responsaveis ?? []).map((p) => ({
      nome: /^Respons[aá]vel CPF/i.test(p.nome) ? "Nome não informado" : p.nome,
      cpf: mascararCpf(p.cpf),
      orgao: p.ide_oc && p.nr_oc ? `${p.ide_oc === "9" ? p.dsc_oc ?? "Conselho" : ORGAO[p.ide_oc] ?? "Conselho"} ${p.nr_oc}/${p.uf_oc ?? ""}` : null,
    })),
  }))

  const conta = (pred: (l: LinhaRelatorio) => boolean) => linhas.filter(pred).length
  const porTipo: Record<string, number> = {}
  for (const l of linhas) porTipo[l.tipo] = (porTipo[l.tipo] ?? 0) + 1

  // Agentes e responsáveis contam só eventos que valem (não excluídos nem substituídos)
  const vigentes = linhas.filter((l) => !["excluido", "retificado"].includes(l.status))
  const agentes = new Map<string, { codigo: string; descricao: string; eventos: number }>()
  const responsaveis = new Map<string, { nome: string; cpf: string; orgao: string | null; eventos: number }>()
  for (const l of vigentes) {
    for (const a of l.agentes) {
      const atual = agentes.get(a.codigo) ?? { ...a, eventos: 0 }
      atual.eventos++
      agentes.set(a.codigo, atual)
    }
    for (const p of l.responsaveis) {
      const k = `${p.cpf}|${p.orgao}`
      const atual = responsaveis.get(k) ?? { ...p, eventos: 0 }
      atual.eventos++
      responsaveis.set(k, atual)
    }
  }

  return {
    geradoEm: new Date().toISOString(),
    filtros: { ...f, de, ate },
    empresa: empresa ?? { razao_social: "", cnpj: "" },
    resumo: {
      total: linhas.length,
      aceitos: conta((l) => l.status === "processado"),
      aguardando: conta((l) => ["enviado", "processando"].includes(l.status)),
      recusados: conta((l) => ["erro", "rejeitado"].includes(l.status)),
      naoEnviados: conta((l) => ["pendente", "rascunho", "validado"].includes(l.status)),
      excluidos: conta((l) => l.status === "excluido"),
      retificados: conta((l) => l.status === "retificado"),
      porTipo,
    },
    recusados: linhas.filter((l) => ["erro", "rejeitado"].includes(l.status)),
    agentes: [...agentes.values()].sort((a, b) => b.eventos - a.eventos),
    responsaveis: [...responsaveis.values()].sort((a, b) => b.eventos - a.eventos),
    linhas,
  }
}
