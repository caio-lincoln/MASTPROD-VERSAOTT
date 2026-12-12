"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { cn } from "@/lib/utils"
import {
  GraduationCap,
  Users,
  HardHat,
  Building2,
  BookOpen,
  AlertTriangle,
  FileText,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  LayoutDashboard,
  MapPinned,
  Stethoscope,
  Boxes,
  FileStack,
  X,
  ChevronsUpDown,
  Check,
  Search,
  LayoutGrid,
  UserCog,
  FileBarChart,
  type LucideIcon,
} from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import { BrandLogo } from "@/components/brand-logo"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"

export interface MenuItem {
  href: string
  label: string
  icon: LucideIcon
  description: string
}

export interface EmpresaResumo {
  id: string
  razao_social: string
  cnpj: string
}

/** Seções que existem dentro de cada empresa (/empresa/[id]/...). */
const SECOES_EMPRESA: { grupo: string; itens: { sub: string; label: string; icon: LucideIcon; description: string }[] }[] = [
  {
    grupo: "Empresa",
    itens: [{ sub: "", label: "Visão geral", icon: LayoutDashboard, description: "Situação da empresa e próximos passos" }],
  },
  {
    grupo: "Cadastros",
    itens: [
      { sub: "funcionarios", label: "Funcionários", icon: Users, description: "Trabalhadores e vínculos" },
      { sub: "ambientes", label: "Ambientes e responsáveis", icon: MapPinned, description: "Locais de trabalho e responsáveis técnicos" },
      { sub: "ghe", label: "GHE", icon: Boxes, description: "Grupos de cargos com a mesma exposição" },
      { sub: "saude", label: "Clínicas e médicos", icon: Stethoscope, description: "Coordenador do PCMSO, examinadores e clínicas" },
    ],
  },
  {
    grupo: "eSocial",
    itens: [
      { sub: "eventos", label: "Eventos SST", icon: FileText, description: "S-2210, S-2220, S-2221 e S-2240" },
      { sub: "relatorios", label: "Relatórios", icon: FileBarChart, description: "Resultado dos envios, agentes e responsáveis" },
    ],
  },
  {
    grupo: "Gestão",
    itens: [
      { sub: "riscos", label: "Riscos", icon: AlertTriangle, description: "Inventário de riscos" },
      { sub: "epis", label: "EPIs", icon: HardHat, description: "Entrega e controle de EPIs" },
      { sub: "treinamentos", label: "Treinamentos", icon: GraduationCap, description: "Capacitações e validade" },
      { sub: "documentos", label: "Documentos", icon: FileStack, description: "PGR, LTCAT, PCMSO, laudos e programas" },
      { sub: "biblioteca", label: "Biblioteca", icon: BookOpen, description: "Documentos e modelos" },
    ],
  },
]

const SECOES_GERAIS: MenuItem[] = [
  { href: "/dashboard", label: "Todas as empresas", icon: LayoutGrid, description: "Resumo de todas as empresas" },
  { href: "/dashboard/companies", label: "Cadastro de empresas", icon: Building2, description: "Empregadores e estabelecimentos" },
  { href: "/dashboard/settings", label: "Configurações", icon: Settings, description: "Certificados digitais e ambiente" },
  { href: "/dashboard/usuarios", label: "Usuários", icon: UserCog, description: "Acessos e senhas" },
]

export function menuDaEmpresa(empresaId: string | null) {
  return SECOES_EMPRESA.map((g) => ({
    grupo: g.grupo,
    itens: g.itens.map<MenuItem>((i) => ({
      href: empresaId ? `/empresa/${empresaId}${i.sub ? `/${i.sub}` : ""}` : "",
      label: i.label,
      icon: i.icon,
      description: i.description,
    })),
  }))
}

/** Item do menu correspondente à rota atual (o mais específico). */
export function itemAtivo(pathname: string, empresaId: string | null): MenuItem | undefined {
  const todos = [...menuDaEmpresa(empresaId).flatMap((g) => g.itens), ...SECOES_GERAIS].filter((i) => i.href)
  return todos
    .filter((i) => pathname === i.href || (i.href !== "/dashboard" && !/^\/empresa\/[^/]+$/.test(i.href) && pathname.startsWith(i.href + "/")))
    .sort((a, b) => b.href.length - a.href.length)[0]
}

const fmtCnpj = (c: string) => {
  const d = c.replace(/\D/g, "")
  return d.length === 14 ? `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}` : c
}

/** Seletor de empresa: troca de empresa mantendo a mesma seção. */
function SeletorEmpresa({ empresas, atual, mini }: { empresas: EmpresaResumo[]; atual: EmpresaResumo | null; mini: boolean }) {
  const router = useRouter()
  const pathname = usePathname()
  const [aberto, setAberto] = useState(false)
  const [busca, setBusca] = useState("")

  const lista = useMemo(() => {
    const q = busca.trim().toLowerCase()
    return q ? empresas.filter((e) => `${e.razao_social} ${e.cnpj}`.toLowerCase().includes(q)) : empresas
  }, [empresas, busca])

  const trocar = (id: string) => {
    setAberto(false)
    setBusca("")
    // Mantém a seção atual; fora de uma empresa, abre a visão geral da escolhida
    const m = pathname.match(/^\/empresa\/[^/]+(\/.*)?$/)
    router.push(`/empresa/${id}${m?.[1] ?? ""}`)
  }

  return (
    <Popover open={aberto} onOpenChange={setAberto}>
      <PopoverTrigger asChild>
        <button
          className={cn(
            "w-full flex items-center gap-3 rounded-lg border border-sidebar-border bg-sidebar-accent/50 hover:bg-sidebar-accent transition-colors text-left",
            mini ? "justify-center p-2" : "px-3 py-2.5"
          )}
          title={atual?.razao_social ?? "Escolher empresa"}
        >
          <span className="w-8 h-8 rounded-md bg-sidebar-primary/15 text-sidebar-primary flex items-center justify-center shrink-0">
            <Building2 className="w-4 h-4" />
          </span>
          {!mini && (
            <>
              <span className="min-w-0 flex-1">
                <span className="block text-[11px] uppercase tracking-[0.08em] text-sidebar-foreground/60">Empresa</span>
                <span className="block text-sm font-medium text-white truncate">{atual?.razao_social ?? "Escolher empresa"}</span>
              </span>
              <ChevronsUpDown className="w-4 h-4 text-sidebar-foreground/60 shrink-0" />
            </>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" side="bottom" className="w-[min(320px,calc(100vw-2rem))] p-0">
        {empresas.length > 6 && (
          <div className="p-2 border-b border-border relative">
            <Search className="absolute left-5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              autoFocus
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar empresa"
              className="w-full h-9 pl-9 pr-3 rounded-md bg-muted text-sm outline-none"
            />
          </div>
        )}
        <ul className="max-h-72 overflow-y-auto p-1">
          {lista.map((e) => (
            <li key={e.id}>
              <button onClick={() => trocar(e.id)} className="w-full flex items-center gap-3 rounded-md px-3 py-2 text-left hover:bg-accent">
                <span className="min-w-0 flex-1">
                  <span className="block text-sm text-foreground truncate">{e.razao_social}</span>
                  <span className="block text-xs text-muted-foreground tabular-nums">{fmtCnpj(e.cnpj)}</span>
                </span>
                {atual?.id === e.id && <Check className="w-4 h-4 text-brand-strong shrink-0" />}
              </button>
            </li>
          ))}
          {!lista.length && <li className="px-3 py-4 text-sm text-muted-foreground text-center">Nenhuma empresa encontrada</li>}
        </ul>
        <div className="border-t border-border p-1">
          <Link href="/dashboard" onClick={() => setAberto(false)} className="flex items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-accent">
            <LayoutGrid className="w-4 h-4 text-muted-foreground" /> Todas as empresas
          </Link>
          <Link href="/dashboard/companies" onClick={() => setAberto(false)} className="flex items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-accent">
            <Building2 className="w-4 h-4 text-muted-foreground" /> Cadastrar ou editar empresas
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  )
}

export function Sidebar({
  empresas,
  empresaAtual,
  isAdmin = false,
  mobileOpen = false,
  onMobileClose,
}: {
  empresas: EmpresaResumo[]
  empresaAtual: EmpresaResumo | null
  isAdmin?: boolean
  mobileOpen?: boolean
  onMobileClose?: () => void
}) {
  const pathname = usePathname()
  const ativo = itemAtivo(pathname, empresaAtual?.id ?? null)
  const [collapsed, setCollapsed] = useState(false)

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem("mp-sidebar") === "1")
    } catch {}
  }, [])
  // No celular o menu é uma gaveta: fecha ao navegar
  useEffect(() => {
    onMobileClose?.()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname])
  const mini = collapsed && !mobileOpen

  const alternar = () => {
    setCollapsed((c) => {
      try {
        localStorage.setItem("mp-sidebar", c ? "0" : "1")
      } catch {}
      return !c
    })
  }

  const link = (item: MenuItem, desabilitado = false) => {
    const Icon = item.icon
    const isActive = !desabilitado && ativo?.href === item.href
    const classe = cn(
      "relative flex items-center gap-3 rounded-md text-sm transition-colors",
      mini ? "justify-center h-10" : "px-3 h-10 lg:h-9",
      desabilitado
        ? "text-sidebar-foreground/35 cursor-not-allowed"
        : isActive
          ? "bg-sidebar-accent text-white font-medium"
          : "text-sidebar-foreground hover:text-white hover:bg-sidebar-accent/60"
    )
    const conteudo = (
      <>
        {isActive && <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-sidebar-primary" />}
        <Icon className={cn("w-[18px] h-[18px] shrink-0", isActive ? "text-sidebar-primary" : "")} strokeWidth={1.75} />
        {!mini && <span className="truncate">{item.label}</span>}
      </>
    )
    return desabilitado ? (
      <span className={classe} title="Escolha uma empresa acima">
        {conteudo}
      </span>
    ) : (
      <Link href={item.href} title={mini ? item.label : undefined} className={classe}>
        {conteudo}
      </Link>
    )
  }

  const grupoTitulo = (t: string) =>
    !mini && <p className="px-3 mb-1.5 text-[11px] font-medium uppercase tracking-[0.08em] text-sidebar-foreground/50">{t}</p>

  return (
    <>
      {mobileOpen && <div className="fixed inset-0 z-40 bg-[#0f1317]/50 backdrop-blur-[1px] lg:hidden" onClick={onMobileClose} aria-hidden />}
      <aside
        className={cn(
          "no-print bg-sidebar text-sidebar-foreground border-r border-sidebar-border flex flex-col",
          "fixed inset-y-0 left-0 z-50 w-72 h-dvh transition-transform duration-200",
          "lg:sticky lg:top-0 lg:z-30 lg:h-screen lg:translate-x-0 lg:transition-[width]",
          mobileOpen ? "translate-x-0 shadow-pop" : "-translate-x-full",
          collapsed ? "lg:w-[72px]" : "lg:w-64"
        )}
      >
        <div className={cn("h-16 flex items-center border-b border-sidebar-border", mini ? "justify-center" : "px-5 justify-between")}>
          {!mini && <BrandLogo variant="white-short" width={136} height={31} className="shrink-0" />}
          <button
            onClick={alternar}
            aria-label={collapsed ? "Expandir menu" : "Recolher menu"}
            className="hidden lg:inline-flex p-1.5 rounded-md text-sidebar-foreground/70 hover:text-white hover:bg-sidebar-accent transition-colors"
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
          <button
            onClick={onMobileClose}
            aria-label="Fechar menu"
            className="lg:hidden p-1.5 rounded-md text-sidebar-foreground/70 hover:text-white hover:bg-sidebar-accent transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className={cn("pt-4", mini ? "px-2" : "px-3")}>
          <SeletorEmpresa empresas={empresas} atual={empresaAtual} mini={mini} />
        </div>

        <nav className="flex-1 overflow-y-auto custom-scrollbar px-3 py-4 space-y-5">
          {menuDaEmpresa(empresaAtual?.id ?? null).map((g) => (
            <div key={g.grupo}>
              {grupoTitulo(g.grupo)}
              <ul className="space-y-0.5">
                {g.itens.map((item) => (
                  <li key={item.label}>{link(item, !empresaAtual)}</li>
                ))}
              </ul>
            </div>
          ))}
          <div>
            {grupoTitulo("Geral")}
            <ul className="space-y-0.5">
              {SECOES_GERAIS.filter((i) => isAdmin || i.href !== "/dashboard/usuarios").map((item) => (
                <li key={item.href}>{link(item)}</li>
              ))}
            </ul>
          </div>
        </nav>

        {!mini && (
          <div className="px-5 py-4 border-t border-sidebar-border">
            <Link href="/dashboard/help" className="text-xs text-sidebar-foreground/70 hover:text-white transition-colors">
              Ajuda e manual de uso
            </Link>
          </div>
        )}
      </aside>
    </>
  )
}
