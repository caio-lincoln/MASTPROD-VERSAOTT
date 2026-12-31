import { z } from "zod"
import { faltasAgente } from "../esocial/events/S-2240/agente.ts"

/**
 * Importação de PGR: formato do arquivo e regras de conferência, usados na tela e no servidor.
 * O arquivo traz o que foi extraído do documento; nada é gravado antes da revisão.
 */

const AUSENCIA = "09.01.001"
const texto = (max: number) => z.string().trim().max(max)
const opcional = (max: number) => z.preprocess((v) => (typeof v === "number" ? String(v) : (v ?? null)), texto(max).nullable())
const obrigatorio = (max: number) => texto(max).min(1, "obrigatório")
const numero = z.number().finite().nullish().transform((v) => v ?? null)
const simNao = z.enum(["S", "N"])
const incluir = z.boolean().default(true)
const lista = <T extends z.ZodTypeAny>(item: T) => z.array(item).max(1000).default([])

const agente = z.object({
  codAgNoc: z.string().regex(/^(\d{2}\.\d{2}\.\d{3})?$/, "código fora do formato da Tabela 24"),
  dscAgNoc: texto(100).nullish(),
  tpAval: z.enum(["1", "2"]).nullish(),
  intConc: numero,
  limTol: numero,
  unMed: numero,
  tecMedicao: texto(40).nullish(),
  nrProcJud: texto(30).nullish(),
  utilizEPC: z.enum(["0", "1", "2"]).nullish(),
  eficEpc: simNao.nullish(),
  utilizEPI: z.enum(["0", "1", "2"]).nullish(),
  eficEpi: simNao.nullish(),
  epis: z.array(texto(255)).max(50).default([]),
  epiCompl: z
    .object({ medProtecao: simNao, condFuncto: simNao, usoInint: simNao, przValid: simNao, periodicTroca: simNao, higienizacao: simNao })
    .nullish(),
})

export const esquemaPgr = z.object({
  fonte: opcional(300),
  documento: z.object({ data_emissao: opcional(10), validade: opcional(10), responsavel_nome: opcional(200), consultoria: opcional(200) }),
  empresa: z.object({ razao_social: obrigatorio(300), cnpj: obrigatorio(20) }),
  responsaveis: lista(
    z.object({
      incluir,
      nome: obrigatorio(200),
      cpf: z.string().transform((v) => v.replace(/\D/g, "")).refine((v) => v.length === 11, "CPF precisa ter 11 dígitos"),
      ide_oc: z.enum(["1", "4", "9"]).nullish(),
      dsc_oc: opcional(20),
      nr_oc: opcional(14),
      uf_oc: opcional(2),
    })
  ),
  ambientes: lista(
    z.object({
      incluir,
      nome: obrigatorio(200),
      local_amb: z.enum(["1", "2"]).default("1"),
      dsc_setor: obrigatorio(100),
      tp_insc: z.enum(["1", "3", "4"]).default("1"),
      nr_insc: obrigatorio(20),
    })
  ),
  ghes: lista(
    z.object({
      incluir,
      nome: obrigatorio(80),
      cargos: z.array(texto(200)).max(200),
      ambiente: obrigatorio(200),
      dscAtivDes: obrigatorio(999),
      obsCompl: opcional(999),
      agentes: z.array(agente).min(1, "sem agente"),
      /** 09.01.001 sugerido na extração, sem estar escrito no PGR: exige confirmação na revisão */
      ausencia_deduzida: z.boolean().default(false),
    })
  ),
  riscos: lista(
    z.object({
      incluir,
      cargo: opcional(200),
      setor: opcional(200),
      nome_risco: obrigatorio(300),
      tipo: opcional(50),
      severidade: opcional(50),
      probabilidade: opcional(50),
      severidade_pgr: opcional(50),
      probabilidade_pgr: opcional(50),
      nivel_risco: opcional(50),
      exposicao: opcional(100),
      meio_propagacao: opcional(200),
      metodologia: opcional(300),
      fonte_geradora: opcional(1000),
      medidas_controle: opcional(5000),
      consequencias: opcional(3000),
      observacoes: opcional(3000),
      cod_agente_nocivo: opcional(9),
      data_identificacao: opcional(10),
      responsavel: opcional(200),
    })
  ),
  epis: lista(z.object({ incluir, nome: obrigatorio(300), certificado_aprovacao: opcional(30) })),
  medicoes: lista(
    z.object({
      agente: obrigatorio(200),
      cargo: opcional(200),
      data: opcional(10),
      equipamento: opcional(300),
      calibracao: opcional(300),
      nr15: numero,
      nho01: numero,
      dose_nr15: numero,
      dose_nho01: numero,
      valor_pgr: numero,
    })
  ),
  plano_acao: lista(
    z.object({
      acao: obrigatorio(1000),
      prioridade: opcional(50),
      onde: opcional(500),
      por_que: opcional(2000),
      como: opcional(2000),
      acompanhamento: opcional(2000),
      responsavel: opcional(200),
      cronograma: opcional(100),
      meses: opcional(200),
    })
  ),
  pendencias: lista(z.object({ prioridade: opcional(50), item: obrigatorio(300), detalhe: opcional(3000), paginas: opcional(100) })),
  /** Cria o rascunho do PGR com o plano de ação e as medições */
  criar_rascunho: z.boolean().default(true),
})

export type DadosPgr = z.infer<typeof esquemaPgr>
export type GhePgr = DadosPgr["ghes"][number]
export type RiscoPgr = DadosPgr["riscos"][number]

/** Lê o arquivo; em caso de erro devolve mensagens com o caminho do campo. */
export function lerPgr(json: unknown): { dados: DadosPgr; erros: null } | { dados: null; erros: string[] } {
  const r = esquemaPgr.safeParse(json)
  if (r.success) return { dados: r.data, erros: null }
  const erros = r.error.issues.slice(0, 12).map((i) => {
    const caminho = i.path.map((p) => (typeof p === "number" ? `item ${p + 1}` : p)).join(" › ")
    return `${caminho || "arquivo"}: ${i.message === "Required" ? "não informado" : i.message}`
  })
  if (r.error.issues.length > erros.length) erros.push(`e mais ${r.error.issues.length - erros.length} problema(s).`)
  return { dados: null, erros }
}

/** Chave de comparação de nomes: sem acento, caixa e espaços repetidos. */
export const chave = (c: string | null | undefined) =>
  (c ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim().toLowerCase()

const inscricao = (v: string) => v.replace(/[^0-9A-Za-z]/g, "").toUpperCase()

/** Mesma empresa: CNPJ com a mesma raiz (matriz e filiais); CPF precisa ser igual. */
export function mesmaEmpresa(a: string, b: string) {
  const [x, y] = [inscricao(a), inscricao(b)]
  return x.length === 14 && y.length === 14 ? x.slice(0, 8) === y.slice(0, 8) : x === y
}

/** O que impede o GHE de entrar ativo. `donoDoCargo` diz em que outro GHE ativo o cargo já está. */
export function pendenciasGhe(g: GhePgr, donoDoCargo: (cargo: string) => string | undefined, temResponsavel: boolean): string[] {
  const p: string[] = []
  if (g.ausencia_deduzida) p.push("Confirme que não há agente nocivo: o PGR não traz código do eSocial para este cargo.")
  g.agentes.forEach((a) => {
    const f = faltasAgente(a)
    if (f.length) p.push(`${a.codAgNoc || "Agente sem código"}: falta ${f.join(", ")}.`)
  })
  const codigos = g.agentes.map((a) => a.codAgNoc)
  if (codigos.includes(AUSENCIA) && codigos.length > 1) p.push("09.01.001 não pode vir junto de outros agentes.")
  if (new Set(codigos).size !== codigos.length) p.push("Há agente repetido.")
  for (const c of g.cargos) {
    const dono = donoDoCargo(c)
    if (dono) p.push(`O cargo ${c} já está no GHE ${dono}.`)
  }
  if (!temResponsavel) p.push("Falta o responsável técnico.")
  return p
}

/** Setores usados por GHEs incluídos que não serão gravados nem existem no cadastro. */
export function ambientesFaltando(d: DadosPgr, existentes: string[]) {
  const ok = new Set([...existentes.map(chave), ...d.ambientes.filter((a) => a.incluir).map((a) => chave(a.nome))])
  return [...new Set(d.ghes.filter((g) => g.incluir && !ok.has(chave(g.ambiente))).map((g) => g.ambiente))]
}

const junta = (partes: [string, string | null | undefined][]) =>
  partes.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join("\n")

/** Dados do PGR sem coluna própria no inventário vão para a descrição. A 1ª linha identifica o cargo. */
export const descricaoRisco = (r: RiscoPgr) =>
  junta([
    ["Cargo", r.cargo],
    ["Exposição", r.exposicao],
    ["Propagação", r.meio_propagacao],
    ["Metodologia", r.metodologia],
    ["Classificação no PGR", [r.probabilidade_pgr && `probabilidade ${r.probabilidade_pgr}`, r.severidade_pgr && `severidade ${r.severidade_pgr}`, r.nivel_risco && `nível ${r.nivel_risco}`].filter(Boolean).join("; ")],
    ["Observações", r.observacoes],
  ])

/** Identifica o mesmo risco em uma nova importação: risco + setor + cargo. */
export const chaveRisco = (nome: string, setor: string | null, descricao: string | null) =>
  [nome, setor, descricao?.match(/^Cargo: (.*)$/m)?.[1]].map(chave).join("|")

export const textoPlano = (d: DadosPgr) =>
  d.plano_acao
    .map((p, i) =>
      `${i + 1}. ${p.acao}\n` +
      junta([["Prioridade", p.prioridade], ["Onde", p.onde], ["Por quê", p.por_que], ["Como", p.como], ["Responsável", p.responsavel], ["Prazo", [p.meses, p.cronograma].filter(Boolean).join(", ")], ["Acompanhamento", p.acompanhamento]])
    )
    .join("\n\n")

const br = (v: number | null) => (v === null ? null : String(v).replace(".", ","))

export const textoMedicoes = (d: DadosPgr) =>
  d.medicoes
    .map((m) =>
      `${m.agente}${m.cargo ? ` - ${m.cargo}` : ""}\n` +
      junta([["Data", m.data?.split("-").reverse().join("/")], ["Equipamento", m.equipamento], ["Calibração", m.calibracao], ["Resultado NR-15", br(m.nr15)], ["Resultado NHO 01", br(m.nho01)], ["Dose diária NR-15 (%)", br(m.dose_nr15)], ["Dose diária NHO 01 (%)", br(m.dose_nho01)], ["Valor usado no inventário", br(m.valor_pgr)]])
    )
    .join("\n\n")
