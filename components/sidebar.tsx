"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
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
  X,
  type LucideIcon,
} from "lucide-react"
import { useEffect, useState } from "react"
import { BrandLogo } from "@/components/brand-logo"

export interface MenuItem {
  href: string
  label: string
  icon: LucideIcon
  description: string
}

/** Navegação agrupada pela ordem natural de trabalho: cadastrar, enviar, acompanhar. */
export const MENU: { grupo: string; itens: MenuItem[] }[] = [
  {
    grupo: "Geral",
    itens: [{ href: "/dashboard", label: "Visão geral", icon: LayoutDashboard, description: "Resumo das empresas e pendências" }],
  },
  {
    grupo: "Cadastros",
    itens: [
      { href: "/dashboard/companies", label: "Empresas", icon: Building2, description: "Empregadores e estabelecimentos" },
      { href: "/dashboard/employees", label: "Funcionários", icon: Users, description: "Trabalhadores e vínculos" },
      { href: "/dashboard/sst-cadastros", label: "Ambientes e responsáveis", icon: MapPinned, description: "Locais de trabalho e responsáveis técnicos" },
    ],
  },
  {
    grupo: "eSocial",
    itens: [{ href: "/dashboard/esocial", label: "Eventos SST", icon: FileText, description: "S-2210, S-2220 e S-2240" }],
  },
  {
    grupo: "Gestão",
    itens: [
      { href: "/dashboard/risks", label: "Riscos", icon: AlertTriangle, description: "Inventário de riscos" },
      { href: "/dashboard/ppe", label: "EPIs", icon: HardHat, description: "Entrega e controle de EPIs" },
      { href: "/dashboard/trainings", label: "Treinamentos", icon: GraduationCap, description: "Capacitações e validade" },
      { href: "/dashboard/library", label: "Biblioteca", icon: BookOpen, description: "Documentos e modelos" },
    ],
  },
  {
    grupo: "Sistema",
    itens: [{ href: "/dashboard/settings", label: "Configurações", icon: Settings, description: "Certificados digitais e ambiente" }],
  },
]

export function itemAtivo(pathname: string): MenuItem | undefined {
  const todos = MENU.flatMap((g) => g.itens)
  return todos
    .filter((i) => pathname === i.href || (i.href !== "/dashboard" && pathname.startsWith(i.href + "/")))
    .sort((a, b) => b.href.length - a.href.length)[0]
}

export function Sidebar({ mobileOpen = false, onMobileClose }: { mobileOpen?: boolean; onMobileClose?: () => void }) {
  const pathname = usePathname()
  const ativo = itemAtivo(pathname)
  const [collapsed, setCollapsed] = useState(false)

  // Lembra a preferência do usuário (só conveniência local)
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
  // Recolhido só vale no desktop; aberto no celular sempre mostra os nomes
  const mini = collapsed && !mobileOpen

  const alternar = () => {
    setCollapsed((c) => {
      try {
        localStorage.setItem("mp-sidebar", c ? "0" : "1")
      } catch {}
      return !c
    })
  }

  return (
    <>
    {mobileOpen && <div className="fixed inset-0 z-40 bg-[#0f1317]/50 backdrop-blur-[1px] lg:hidden" onClick={onMobileClose} aria-hidden />}
    <aside
      className={cn(
        "bg-sidebar text-sidebar-foreground border-r border-sidebar-border flex flex-col",
        "fixed inset-y-0 left-0 z-50 w-72 h-dvh transition-transform duration-200",
        "lg:sticky lg:top-0 lg:z-30 lg:h-screen lg:translate-x-0 lg:transition-[width]",
        mobileOpen ? "translate-x-0 shadow-pop" : "-translate-x-full",
        collapsed ? "lg:w-[72px]" : "lg:w-64"
      )}
    >
      <div className={cn("h-16 flex items-center border-b border-sidebar-border", mini ? "justify-center" : "px-5 justify-between")}>
        {!mini && <BrandLogo variant="white" width={128} height={32} />}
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

      <nav className="flex-1 overflow-y-auto custom-scrollbar px-3 py-4 space-y-5">
        {MENU.map((g) => (
          <div key={g.grupo}>
            {!mini && (
              <p className="px-3 mb-1.5 text-[11px] font-medium uppercase tracking-[0.08em] text-sidebar-foreground/50">{g.grupo}</p>
            )}
            <ul className="space-y-0.5">
              {g.itens.map((item) => {
                const Icon = item.icon
                const isActive = ativo?.href === item.href
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      title={mini ? item.label : undefined}
                      className={cn(
                        "relative flex items-center gap-3 rounded-md text-sm transition-colors",
                        mini ? "justify-center h-10" : "px-3 h-10 lg:h-9",
                        isActive
                          ? "bg-sidebar-accent text-white font-medium"
                          : "text-sidebar-foreground hover:text-white hover:bg-sidebar-accent/60"
                      )}
                    >
                      {isActive && <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-sidebar-primary" />}
                      <Icon className={cn("w-[18px] h-[18px] shrink-0", isActive ? "text-sidebar-primary" : "")} strokeWidth={1.75} />
                      {!mini && <span className="truncate">{item.label}</span>}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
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
