"use client"

import { Ban } from "lucide-react"
import { ConfirmModal } from "@/components/ui/modal"

interface PPECancelModalProps {
  ppe: any
  onClose: () => void
  onConfirm: (id: number, reason: string) => void
}

export function PPECancelModal({ ppe, onClose, onConfirm }: PPECancelModalProps) {
  return (
    <ConfirmModal
      open={!!ppe}
      onOpenChange={(o) => !o && onClose()}
      icon={Ban}
      title="Cancelar EPI"
      description="O EPI deixa de ser oferecido nos formulários. O histórico de entregas continua guardado."
      alvo={ppe ? `${ppe.name}${ppe.ca ? ` · CA ${ppe.ca}` : ""}` : ""}
      pedirMotivo
      motivoLabel="Motivo do cancelamento *"
      confirmLabel="Cancelar EPI"
      onConfirm={(motivo) => onConfirm(ppe.id, motivo)}
    />
  )
}
