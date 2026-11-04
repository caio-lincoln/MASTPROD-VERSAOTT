import React from "react"
import { cn } from "@/lib/utils"
import { LucideIcon, TrendingUp } from "lucide-react"

// --- KPI Card ---
interface KpiCardProps {
  title: string
  value: string | number
  icon: LucideIcon
  trend?: string
  trendUp?: boolean
  description?: string
  className?: string
}

export function KpiCard({ title, value, icon: Icon, trend, trendUp = true, description, className }: KpiCardProps) {
  return (
    <div className={cn("bg-card border border-border rounded-xl p-5 shadow-card", className)}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-muted-foreground">{title}</p>
        <div className="w-9 h-9 rounded-lg bg-brand-soft flex items-center justify-center shrink-0">
          <Icon className="w-[18px] h-[18px] text-brand-strong" strokeWidth={1.75} />
        </div>
      </div>
      <p className="mt-2 text-[28px] leading-none font-semibold tracking-tight text-foreground tabular-nums">{value}</p>
      <div className="mt-3 flex items-center gap-2 min-h-5">
        {trend && (
          <span
            className={cn(
              "inline-flex items-center gap-1 text-xs font-medium",
              trendUp ? "text-success" : "text-destructive"
            )}
          >
            <TrendingUp className={cn("w-3.5 h-3.5", !trendUp && "rotate-180")} />
            {trend}
          </span>
        )}
        {description && <span className="text-xs text-muted-foreground">{description}</span>}
      </div>
    </div>
  )
}

// --- Cabeçalho de página ---
interface DashboardHeaderProps {
  title: string
  subtitle?: string
  children?: React.ReactNode
}

export function DashboardHeader({ title, subtitle, children }: DashboardHeaderProps) {
  return (
    <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold text-foreground tracking-tight">{title}</h1>
        {subtitle && <p className="text-muted-foreground mt-1 text-sm max-w-2xl">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  )
}

// --- Cabeçalho de seção ---
interface SectionHeaderProps {
  title: string
  description?: string
  action?: React.ReactNode
}

export function SectionHeader({ title, description, action }: SectionHeaderProps) {
  return (
    <div className="flex items-center justify-between gap-4 mb-5">
      <div>
        <h2 className="text-base font-semibold text-foreground tracking-tight">{title}</h2>
        {description && <p className="text-sm text-muted-foreground mt-0.5">{description}</p>}
      </div>
      {action}
    </div>
  )
}

// --- Selo de status ---
interface StatusBadgeProps {
  status: string
  type?: "default" | "success" | "warning" | "error" | "info"
}

const STATUS_STYLES = {
  default: "bg-muted text-muted-foreground ring-border",
  success: "bg-success/10 text-success ring-success/20",
  warning: "bg-warning/10 text-warning ring-warning/25",
  error: "bg-destructive/10 text-destructive ring-destructive/20",
  info: "bg-info/10 text-info ring-info/20",
}

const STATUS_DOT = {
  default: "bg-muted-foreground",
  success: "bg-success",
  warning: "bg-warning",
  error: "bg-destructive",
  info: "bg-info",
}

export function statusTipo(status: string): keyof typeof STATUS_STYLES {
  const s = status.toLowerCase()
  if (s.includes("inativ") || s.includes("erro") || s.includes("falha") || s.includes("cancelad") || s.includes("rejeitad") || s.includes("vencid"))
    return "error"
  if (s.includes("sucesso") || s.includes("ativ") || s.includes("enviado") || s.includes("concluí") || s.includes("processado") || s.includes("válido"))
    return "success"
  if (s.includes("pendente") || s.includes("alerta") || s.includes("aguardando") || s.includes("vence")) return "warning"
  if (s.includes("processando") || s.includes("novo") || s.includes("importado")) return "info"
  return "default"
}

export function StatusBadge({ status, type = "default" }: StatusBadgeProps) {
  const finalType = type === "default" ? statusTipo(status) : type
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 w-fit rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset whitespace-nowrap",
        STATUS_STYLES[finalType]
      )}
    >
      <span className={cn("w-1.5 h-1.5 rounded-full", STATUS_DOT[finalType])} />
      {status}
    </span>
  )
}

// --- Contêiner de conteúdo ---
interface ContentContainerProps {
  children: React.ReactNode
  className?: string
  title?: string
  action?: React.ReactNode
}

export function ContentContainer({ children, className, title, action }: ContentContainerProps) {
  return (
    <div className={cn("bg-card border border-border rounded-xl p-5 shadow-card", className)}>
      {(title || action) && (
        <div className="flex items-center justify-between gap-4 mb-4">
          {title && <h3 className="font-semibold text-foreground text-base tracking-tight">{title}</h3>}
          {action}
        </div>
      )}
      {children}
    </div>
  )
}
