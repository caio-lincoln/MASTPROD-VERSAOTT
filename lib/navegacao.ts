import {
  AlertTriangle,
  BookOpen,
  Boxes,
  Building2,
  CheckCircle2,
  Clock,
  CloudDownload,
  FileBarChart,
  FileClock,
  FileStack,
  FileText,
  FileUp,
  FlaskConical,
  GraduationCap,
  HardHat,
  KeyRound,
  Layers,
  LayoutDashboard,
  LayoutGrid,
  LifeBuoy,
  MapPinned,
  Siren,
  Stethoscope,
  UserCog,
  Users,
  XCircle,
  type LucideIcon,
} from "lucide-react"

/**
 * Mapa da plataforma. Menu central, abas de cada área, menu do celular e busca rápida
 * saem daqui: para incluir ou mover uma tela, altere só este arquivo.
 */

export interface EmpresaResumo {
  id: string
  razao_social: string
  cnpj: string
}

/** Números mostrados ao lado dos itens do menu (GET /api/empresas/[id]/resumo). */
export interface Contadores {
  funcionarios: number
  treinamentos: number
  epis: number
  prontos: number
  aguardando: number
  com_erro: number
  sem_s2240: number
  documentos: number
}

type Tom = "erro" | "atencao" | "neutro"

export interface ItemNav {
  /** Dentro da empresa: caminho após /empresa/[id]/. Nas telas gerais: endereço completo. */
  destino: string
  label: string
  descricao: string
  icon: LucideIcon
  contador?: { campo: keyof Contadores; tom: Tom; texto: (n: number) => string }
  soAdmin?: boolean
}

export interface GrupoNav {
  id: string
  label: string
  escopo: "empresa" | "geral"
  /** Telas da área (também viram as abas no topo do conteúdo) */
  itens: ItemNav[]
  /** Coluna à direita do painel: atalhos para o que se faz com mais frequência */
  atalhos?: { titulo: string; itens: ItemNav[] }
}

const n = (v: number) => v.toLocaleString("pt-BR")

export const VISAO_GERAL: ItemNav = {
  destino: "",
  label: "Visão geral",
  descricao: "Pendências, vencimentos e situação da empresa",
  icon: LayoutDashboard,
}

export const GRUPOS: GrupoNav[] = [
  {
    id: "pessoas",
    label: "Pessoas",
    escopo: "empresa",
    itens: [
      { destino: "funcionarios", label: "Funcionários", descricao: "Trabalhadores, vínculos e matrículas", icon: Users, contador: { campo: "funcionarios", tom: "neutro", texto: (v) => `${n(v)} ativos` } },
      { destino: "treinamentos", label: "Treinamentos", descricao: "Capacitações e validade dos certificados", icon: GraduationCap, contador: { campo: "treinamentos", tom: "atencao", texto: (v) => `${n(v)} a renovar` } },
      { destino: "epis", label: "EPIs", descricao: "Equipamentos, validade do CA e estoque", icon: HardHat, contador: { campo: "epis", tom: "atencao", texto: (v) => `${n(v)} a repor` } },
      { destino: "saude", label: "Clínicas e médicos", descricao: "Coordenador do PCMSO e examinadores", icon: Stethoscope },
    ],
    atalhos: {
      titulo: "Atalhos",
      itens: [
        { destino: "funcionarios?importar=1", label: "Importar do eSocial", descricao: "Traz trabalhadores e vínculos do arquivo do portal", icon: CloudDownload },
        { destino: "eventos?novo=S-2220", label: "Registrar ASO", descricao: "Evento S-2220", icon: Stethoscope },
      ],
    },
  },
  {
    id: "riscos",
    label: "Riscos e ambientes",
    escopo: "empresa",
    itens: [
      { destino: "ambientes", label: "Ambientes e responsáveis", descricao: "Locais de trabalho e quem assina os registros", icon: MapPinned },
      { destino: "ghe", label: "GHE", descricao: "Cargos com a mesma exposição", icon: Boxes },
      { destino: "riscos", label: "Inventário de riscos", descricao: "Perigos, severidade e medidas de controle", icon: AlertTriangle },
      { destino: "importar", label: "Importar PGR", descricao: "Traz ambientes, GHEs, riscos e EPIs para conferir e gravar", icon: FileUp },
    ],
    atalhos: {
      titulo: "Atalhos",
      itens: [
        { destino: "eventos?novo=lote", label: "Gerar S-2240 em lote", descricao: "Usa os ambientes e os GHEs cadastrados", icon: Layers },
        { destino: "documentos/pgr", label: "Abrir o PGR", descricao: "Usa os GHEs e o inventário de riscos", icon: FileText },
      ],
    },
  },
  {
    id: "esocial",
    label: "eSocial",
    escopo: "empresa",
    itens: [
      { destino: "eventos", label: "Eventos SST", descricao: "Gerar, enviar e acompanhar os eventos", icon: FileText },
      { destino: "relatorios", label: "Relatórios", descricao: "Resultado dos envios, para imprimir ou exportar", icon: FileBarChart },
      { destino: "eventos?situacao=prontos", label: "Prontos para enviar", descricao: "Gerados, falta transmitir", icon: FileClock, contador: { campo: "prontos", tom: "atencao", texto: n } },
      { destino: "eventos?situacao=aguardando", label: "Aguardando retorno", descricao: "Enviados, falta consultar", icon: Clock, contador: { campo: "aguardando", tom: "neutro", texto: n } },
      { destino: "eventos?situacao=erros", label: "Com erro", descricao: "Recusados pelo eSocial", icon: XCircle, contador: { campo: "com_erro", tom: "erro", texto: n } },
      { destino: "eventos?situacao=processados", label: "Processados", descricao: "Aceitos, com recibo", icon: CheckCircle2 },
    ],
    atalhos: {
      titulo: "Novo evento",
      itens: [
        { destino: "eventos?novo=lote", label: "S-2240 em lote", descricao: "Vários trabalhadores de uma vez", icon: Layers, contador: { campo: "sem_s2240", tom: "atencao", texto: (v) => `faltam ${n(v)}` } },
        { destino: "eventos?novo=S-2240", label: "Condições ambientais", descricao: "S-2240, um trabalhador", icon: MapPinned },
        { destino: "eventos?novo=S-2220", label: "ASO", descricao: "S-2220", icon: Stethoscope },
        { destino: "eventos?novo=S-2221", label: "Exame toxicológico", descricao: "S-2221", icon: FlaskConical },
        { destino: "eventos?novo=S-2210", label: "Acidente (CAT)", descricao: "S-2210", icon: Siren },
      ],
    },
  },
  {
    id: "documentos",
    label: "Documentos",
    escopo: "empresa",
    itens: [
      { destino: "documentos", label: "Documentos de SST", descricao: "Programas, laudos e análises, com validade", icon: FileStack, contador: { campo: "documentos", tom: "atencao", texto: (v) => `${n(v)} a renovar` } },
      { destino: "biblioteca", label: "Biblioteca", descricao: "Arquivos e modelos guardados", icon: BookOpen },
    ],
    atalhos: {
      titulo: "Ir direto para",
      itens: [
        { destino: "documentos/pgr", label: "PGR", descricao: "Gerenciamento de riscos", icon: FileText },
        { destino: "documentos/pcmso", label: "PCMSO", descricao: "Saúde ocupacional", icon: FileText },
        { destino: "documentos/ltcat", label: "LTCAT", descricao: "Condições ambientais", icon: FileText },
      ],
    },
  },
  {
    id: "administracao",
    label: "Administração",
    escopo: "geral",
    itens: [
      { destino: "/dashboard", label: "Todas as empresas", descricao: "Situação de cada empresa, lado a lado", icon: LayoutGrid },
      { destino: "/dashboard/companies", label: "Cadastro de empresas", descricao: "Incluir, editar e excluir empresas", icon: Building2 },
      { destino: "/dashboard/settings", label: "Certificados digitais", descricao: "Certificado A1, procuração e ambiente de envio", icon: KeyRound },
      { destino: "/dashboard/usuarios", label: "Usuários", descricao: "Acessos e senhas da equipe", icon: UserCog, soAdmin: true },
      { destino: "/dashboard/help", label: "Ajuda", descricao: "Como usar cada parte da plataforma", icon: LifeBuoy },
    ],
  },
]

/** Endereço do item; null quando ele depende de uma empresa e nenhuma foi escolhida. */
export function hrefDe(destino: string, empresaId: string | null): string | null {
  if (destino.startsWith("/")) return destino
  if (!empresaId) return null
  return `/empresa/${empresaId}${destino ? `/${destino}` : ""}`
}

/** Parte do endereço que identifica a tela: "funcionarios" dentro da empresa, caminho completo fora. */
function telaDaRota(pathname: string): string {
  const m = pathname.match(/^\/empresa\/[^/]+(?:\/([^/]+))?/)
  return m ? (m[1] ?? "") : pathname.replace(/\/$/, "")
}

/** Área e tela abertas. Atalhos com "?" não contam: eles levam a uma tela que já está no menu. */
export function localizar(pathname: string): { grupo: GrupoNav | null; item: ItemNav | null } {
  const tela = telaDaRota(pathname)
  if (tela === "") return { grupo: null, item: VISAO_GERAL }
  for (const grupo of GRUPOS) {
    const item = grupo.itens.find((i) => i.destino === tela)
    if (item) return { grupo, item }
  }
  return { grupo: null, item: null }
}

/** Telas da área, sem os filtros (itens com "?") nem o que o usuário não pode abrir. */
export const telasDoGrupo = (grupo: GrupoNav, isAdmin: boolean) => grupo.itens.filter((i) => !i.destino.includes("?") && (isAdmin || !i.soAdmin))

export const fmtCnpj = (c: string) => {
  const d = c.replace(/\D/g, "")
  return d.length === 14 ? `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}` : c
}

/** Texto para busca: sem acentos e em minúsculas. */
export const normalizar = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
