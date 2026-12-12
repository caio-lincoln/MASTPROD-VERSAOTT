/**
 * Catálogo dos documentos de SST que a empresa pode montar na plataforma.
 * Cada tipo traz as seções de texto iniciais (editáveis) e os quadros preenchidos
 * automaticamente com os cadastros da empresa.
 */

export type Bloco = "ghes" | "riscos" | "medicos" | "responsaveis" | "cargos" | "epis"

export interface Secao {
  titulo: string
  texto: string
}

export interface TipoDocumento {
  chave: string
  sigla: string
  nome: string
  /** Norma de referência, só para orientar */
  norma?: string
  /** Validade sugerida ao emitir; sem valor, o documento não vence sozinho */
  validadeMeses?: number
  blocos: Bloco[]
  secoes: Secao[]
  /** Documento que não é montado aqui: o card leva para outra tela */
  link?: { sub: string; texto: string }
}

export const NOMES_BLOCO: Record<Bloco, string> = {
  ghes: "Grupos homogêneos de exposição (GHE)",
  riscos: "Inventário de riscos",
  medicos: "Médicos e clínicas",
  responsaveis: "Responsáveis técnicos",
  cargos: "Cargos e número de trabalhadores",
  epis: "Equipamentos de proteção individual",
}

const IDENTIFICACAO: Secao = {
  titulo: "Objetivo",
  texto: "",
}

const s = (titulo: string, texto = ""): Secao => ({ titulo, texto })

const PGR_SECOES = (setor?: string): Secao[] => [
  { ...IDENTIFICACAO, texto: `Estabelecer o gerenciamento dos riscos ocupacionais da empresa${setor ? ` no ${setor}` : ""}, conforme a NR-01, identificando perigos, avaliando riscos e definindo as medidas de prevenção.` },
  s("Abrangência", "Aplica-se a todos os estabelecimentos, setores e trabalhadores da empresa, inclusive terceiros que atuem nas suas dependências."),
  s("Responsabilidades"),
  s("Metodologia de avaliação dos riscos", "Os riscos são classificados pela combinação da severidade das possíveis lesões ou agravos à saúde com a probabilidade de ocorrência."),
  s("Plano de ação", "Descreva as medidas de prevenção, os responsáveis e os prazos de implantação."),
  s("Acompanhamento e revisão", "O inventário de riscos e o plano de ação são revistos a cada dois anos, ou antes, quando houver mudança nos processos, acidente ou doença relacionada ao trabalho."),
]

export const CATALOGO: TipoDocumento[] = [
  {
    chave: "aep",
    sigla: "AEP",
    nome: "Avaliação Ergonômica Preliminar",
    norma: "NR-17",
    blocos: ["cargos", "responsaveis"],
    secoes: [s("Objetivo", "Identificar, de forma preliminar, os fatores de risco ergonômico das situações de trabalho, conforme a NR-17."), s("Situações de trabalho avaliadas"), s("Fatores de risco identificados"), s("Recomendações")],
  },
  {
    chave: "aet",
    sigla: "AET",
    nome: "Análise Ergonômica do Trabalho",
    norma: "NR-17",
    blocos: ["cargos", "responsaveis"],
    secoes: [s("Objetivo"), s("Demanda"), s("Análise das situações de trabalho"), s("Diagnóstico"), s("Recomendações e cronograma")],
  },
  {
    chave: "apr",
    sigla: "APR",
    nome: "Análise Preliminar de Risco",
    blocos: ["riscos"],
    secoes: [s("Atividade analisada"), s("Etapas da atividade"), s("Perigos e medidas de controle"), s("Equipe responsável")],
  },
  {
    chave: "aso",
    sigla: "ASO",
    nome: "Atestado de Saúde Ocupacional",
    norma: "NR-07",
    blocos: [],
    secoes: [],
    link: { sub: "eventos", texto: "Registrado em Eventos SST (S-2220)" },
  },
  {
    chave: "dir",
    sigla: "DIR",
    nome: "Declaração de Inexistência de Risco",
    norma: "NR-01",
    blocos: ["responsaveis"],
    secoes: [s("Declaração", "Declaramos, para os fins da NR-01, que as atividades desenvolvidas pela empresa não expõem os trabalhadores a riscos ocupacionais físicos, químicos ou biológicos."), s("Atividades desenvolvidas")],
  },
  {
    chave: "laudo-equipamentos",
    sigla: "Laudos de equipamentos",
    nome: "Elevador, guincho, balancim e andaime suspenso",
    norma: "NR-18",
    blocos: ["responsaveis"],
    secoes: [s("Identificação do equipamento"), s("Inspeção realizada"), s("Resultado"), s("Recomendações")],
  },
  {
    chave: "li",
    sigla: "LI",
    nome: "Laudo de Insalubridade",
    norma: "NR-15",
    blocos: ["ghes", "responsaveis"],
    secoes: [s("Objetivo", "Caracterizar as atividades e operações insalubres, conforme a NR-15."), s("Metodologia"), s("Avaliação por GHE"), s("Conclusão")],
  },
  {
    chave: "lp",
    sigla: "LP",
    nome: "Laudo de Periculosidade",
    norma: "NR-16",
    blocos: ["ghes", "responsaveis"],
    secoes: [s("Objetivo", "Caracterizar as atividades e operações perigosas, conforme a NR-16."), s("Metodologia"), s("Avaliação por GHE"), s("Conclusão")],
  },
  {
    chave: "ltcat",
    sigla: "LTCAT",
    nome: "Laudo Técnico das Condições Ambientais do Trabalho",
    blocos: ["ghes", "responsaveis", "epis"],
    secoes: [
      s("Objetivo", "Registrar as condições ambientais de trabalho e a exposição a agentes nocivos, para fins de aposentadoria especial e do evento S-2240 do eSocial."),
      s("Metodologia de avaliação"),
      s("Instrumentos de medição"),
      s("Conclusão por GHE"),
    ],
  },
  {
    chave: "pae",
    sigla: "PAE",
    nome: "Plano de Atendimento a Emergências",
    validadeMeses: 12,
    blocos: [],
    secoes: [s("Objetivo"), s("Cenários de emergência"), s("Brigada e contatos"), s("Procedimentos de resposta"), s("Simulados")],
  },
  {
    chave: "pca",
    sigla: "PCA",
    nome: "Programa de Conservação Auditiva",
    validadeMeses: 12,
    blocos: ["ghes", "epis"],
    secoes: [s("Objetivo"), s("Avaliação da exposição ao ruído"), s("Medidas de controle"), s("Monitoramento audiométrico"), s("Treinamento")],
  },
  {
    chave: "pcmso",
    sigla: "PCMSO",
    nome: "Programa de Controle Médico de Saúde Ocupacional",
    norma: "NR-07",
    validadeMeses: 12,
    blocos: ["medicos", "ghes", "cargos"],
    secoes: [
      s("Objetivo", "Proteger e preservar a saúde dos trabalhadores em relação aos riscos ocupacionais identificados no PGR, conforme a NR-07."),
      s("Exames por função e periodicidade"),
      s("Relatório analítico"),
      s("Primeiros socorros"),
    ],
  },
  { chave: "pgr", sigla: "PGR NR-1 (Padrão)", nome: "Programa de Gerenciamento de Riscos", norma: "NR-01", validadeMeses: 24, blocos: ["ghes", "riscos", "responsaveis", "epis"], secoes: PGR_SECOES() },
  { chave: "pgr-nr18", sigla: "PGR NR-18 (Construção)", nome: "Programa de Gerenciamento de Riscos", norma: "NR-18", validadeMeses: 24, blocos: ["ghes", "riscos", "responsaveis", "epis"], secoes: PGR_SECOES("canteiro de obras") },
  { chave: "pgr-nr22", sigla: "PGR NR-22 (Mineração)", nome: "Programa de Gerenciamento de Riscos", norma: "NR-22", validadeMeses: 24, blocos: ["ghes", "riscos", "responsaveis", "epis"], secoes: PGR_SECOES("empreendimento de mineração") },
  { chave: "pgr-nr31", sigla: "PGR NR-31 (Rural)", nome: "Programa de Gerenciamento de Riscos", norma: "NR-31", validadeMeses: 24, blocos: ["ghes", "riscos", "responsaveis", "epis"], secoes: PGR_SECOES("trabalho rural") },
  {
    chave: "pgrss",
    sigla: "PGRSS",
    nome: "Plano de Gerenciamento de Resíduos de Serviços de Saúde",
    blocos: [],
    secoes: [s("Objetivo"), s("Classificação dos resíduos"), s("Segregação, acondicionamento e coleta"), s("Destinação final"), s("Treinamento")],
  },
  {
    chave: "ppp",
    sigla: "PPP",
    nome: "Perfil Profissiográfico Previdenciário",
    blocos: ["ghes", "responsaveis"],
    secoes: [s("Orientação", "O PPP é individual. Desde 2023 é emitido eletronicamente pelo eSocial a partir dos eventos S-2240; use este documento para versões em papel ou complementares.")],
  },
  {
    chave: "ppr",
    sigla: "PPR",
    nome: "Programa de Proteção Respiratória",
    validadeMeses: 12,
    blocos: ["ghes", "epis"],
    secoes: [s("Objetivo"), s("Avaliação dos riscos respiratórios"), s("Seleção dos respiradores"), s("Ensaio de vedação"), s("Treinamento e manutenção")],
  },
]

export const tipoDocumento = (chave: string) => CATALOGO.find((t) => t.chave === chave) ?? null
