"use client"

import type React from "react"
import { useState } from "react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { AlertTriangle, type LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"

/*
 * Base dos modais do sistema.
 * - Desktop: janela central com cabeçalho e rodapé fixos e corpo com rolagem.
 * - Celular (< 640px): folha que sobe da base da tela, ocupando a largura toda.
 */

const LARGURAS = {
  sm: "sm:max-w-md",
  md: "sm:max-w-xl",
  lg: "sm:max-w-3xl",
  xl: "sm:max-w-5xl",
} as const

/** Classes que transformam o DialogContent em folha inferior no celular. */
export const MODAL_RESPONSIVO =
  "max-sm:top-auto max-sm:bottom-0 max-sm:left-0 max-sm:translate-x-0 max-sm:translate-y-0 max-sm:w-full max-sm:max-w-full max-sm:rounded-b-none max-sm:rounded-t-2xl max-sm:max-h-[92dvh] max-sm:data-[state=open]:slide-in-from-bottom-8 max-sm:data-[state=closed]:slide-out-to-bottom-8"

interface ModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: React.ReactNode
  description?: React.ReactNode
  icon?: LucideIcon
  tone?: "default" | "danger" | "brand"
  /** Elemento à direita do título (ex.: selo de status) */
  aside?: React.ReactNode
  size?: keyof typeof LARGURAS
  footer?: React.ReactNode
  children: React.ReactNode
  className?: string
  bodyClassName?: string
}

export function Modal({
  open,
  onOpenChange,
  title,
  description,
  icon: Icon,
  tone = "default",
  aside,
  size = "md",
  footer,
  children,
  className,
  bodyClassName,
}: ModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          "p-0 gap-0 flex flex-col w-[calc(100vw-2rem)] max-h-[90dvh] overflow-hidden",
          LARGURAS[size],
          MODAL_RESPONSIVO,
          className
        )}
      >
        <DialogHeader className="px-5 sm:px-6 pt-5 sm:pt-6 pb-4 border-b border-border text-left shrink-0">
          <div className="flex items-start gap-3 pr-8">
            {Icon && (
              <div
                className={cn(
                  "w-10 h-10 rounded-lg flex items-center justify-center shrink-0",
                  tone === "danger" ? "bg-destructive/10 text-destructive" : tone === "brand" ? "bg-brand-soft text-brand-strong" : "bg-muted text-foreground"
                )}
              >
                <Icon className="w-5 h-5" strokeWidth={1.75} />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <DialogTitle className="text-lg leading-snug break-words">{title}</DialogTitle>
                {aside}
              </div>
              {description ? (
                <DialogDescription className="mt-1 text-sm">{description}</DialogDescription>
              ) : (
                <DialogDescription className="sr-only">{typeof title === "string" ? title : "Detalhes"}</DialogDescription>
              )}
            </div>
          </div>
        </DialogHeader>

        <div className={cn("flex-1 overflow-y-auto overscroll-contain px-5 sm:px-6 py-5", bodyClassName)}>{children}</div>

        {footer && (
          <div className="shrink-0 border-t border-border bg-card px-5 sm:px-6 py-4 flex flex-col-reverse sm:flex-row sm:justify-end gap-2 [&>*]:w-full sm:[&>*]:w-auto pb-[max(1rem,env(safe-area-inset-bottom))]">
            {footer}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

/**
 * Rodapé de ações de um formulário dentro do Modal: fica preso à base enquanto o corpo rola;
 * no celular os botões ocupam a largura toda e o principal fica por baixo do polegar.
 */
export const RODAPE_FORM =
  "sticky bottom-0 z-10 -mx-5 sm:-mx-6 -mb-5 mt-6 px-5 sm:px-6 py-4 bg-card border-t border-border flex flex-col-reverse sm:flex-row sm:justify-end gap-2 [&>*]:w-full sm:[&>*]:w-auto"

/** Grupo de informações dentro de um modal de detalhes. */
export function DetailSection({
  title,
  icon: Icon,
  children,
  className,
}: {
  title?: string
  icon?: LucideIcon
  children: React.ReactNode
  className?: string
}) {
  return (
    <section className={cn("space-y-3", className)}>
      {title && (
        <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground">
          {Icon && <Icon className="w-3.5 h-3.5" />}
          {title}
        </h3>
      )}
      {children}
    </section>
  )
}

/** Lista de pares rótulo/valor: 1 coluna no celular, 2 a partir do tablet. */
export function DetailGrid({ children, cols = 2 }: { children: React.ReactNode; cols?: 2 | 3 }) {
  return (
    <dl
      className={cn(
        "grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-border bg-border",
        cols === 3 ? "sm:grid-cols-2 lg:grid-cols-3" : "sm:grid-cols-2"
      )}
    >
      {children}
    </dl>
  )
}

export function DetailItem({
  label,
  value,
  full,
  mono,
}: {
  label: string
  value: React.ReactNode
  full?: boolean
  mono?: boolean
}) {
  const vazio = value === null || value === undefined || value === "" || (typeof value === "number" && Number.isNaN(value))
  return (
    <div className={cn("bg-card px-4 py-3 min-w-0", full && "sm:col-span-full")}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn("mt-0.5 text-sm text-foreground break-words", mono && "tabular-nums", vazio && "text-muted-foreground")}>
        {vazio ? "—" : value}
      </dd>
    </div>
  )
}

/** Bloco de texto longo (descrição, observações). */
export function DetailText({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg border border-border bg-card px-4 py-3 text-sm leading-relaxed text-foreground whitespace-pre-line">{children}</p>
}

/** Aviso dentro de um modal. */
export function ModalNotice({
  tone = "warning",
  title,
  children,
}: {
  tone?: "warning" | "danger" | "info" | "success"
  title?: string
  children?: React.ReactNode
}) {
  const estilos = {
    warning: "border-warning/30 bg-warning/8 text-warning",
    danger: "border-destructive/25 bg-destructive/8 text-destructive",
    info: "border-info/25 bg-info/8 text-info",
    success: "border-success/25 bg-success/8 text-success",
  }
  return (
    <div className={cn("rounded-lg border px-4 py-3 text-sm", estilos[tone])}>
      {title && <p className="font-medium">{title}</p>}
      {children && <div className={cn("text-foreground/80", title && "mt-1")}>{children}</div>}
    </div>
  )
}

/**
 * Confirmação de ação (excluir, inativar, cancelar). Com `pedirMotivo`, exige um texto
 * antes de confirmar.
 */
export function ConfirmModal({
  open,
  onOpenChange,
  title,
  description,
  alvo,
  confirmLabel,
  onConfirm,
  pedirMotivo,
  motivoLabel = "Motivo *",
  tone = "danger",
  icon = AlertTriangle,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: React.ReactNode
  /** Nome do item afetado, mostrado em destaque */
  alvo?: React.ReactNode
  confirmLabel: string
  onConfirm: (motivo: string) => void | Promise<void>
  pedirMotivo?: boolean
  motivoLabel?: string
  tone?: "danger" | "default"
  icon?: LucideIcon
}) {
  const [motivo, setMotivo] = useState("")
  const [enviando, setEnviando] = useState(false)
  const fechar = (o: boolean) => {
    if (enviando) return
    if (!o) setMotivo("")
    onOpenChange(o)
  }
  const confirmar = async () => {
    if (pedirMotivo && !motivo.trim()) return
    setEnviando(true)
    try {
      await onConfirm(motivo.trim())
      setMotivo("")
    } finally {
      setEnviando(false)
    }
  }
  return (
    <Modal
      open={open}
      onOpenChange={fechar}
      size="sm"
      title={title}
      description={description}
      icon={icon}
      tone={tone === "danger" ? "danger" : "default"}
      footer={
        <>
          <Button variant="outline" onClick={() => fechar(false)} disabled={enviando}>
            Voltar
          </Button>
          <Button variant={tone === "danger" ? "destructive" : "default"} onClick={confirmar} disabled={enviando || (pedirMotivo && !motivo.trim())}>
            {enviando ? "Aguarde…" : confirmLabel}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {alvo && <div className="rounded-lg bg-muted px-4 py-3 text-sm font-medium text-foreground break-words">{alvo}</div>}
        {pedirMotivo && (
          <div className="space-y-2">
            <Label htmlFor="confirm-motivo">{motivoLabel}</Label>
            <Textarea id="confirm-motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} className="min-h-[96px]" placeholder="Descreva o motivo" />
          </div>
        )}
      </div>
    </Modal>
  )
}
