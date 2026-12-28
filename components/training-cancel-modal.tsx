"use client"

import { CalendarX } from "lucide-react"
import { ConfirmModal } from "@/components/ui/modal"

interface TrainingCancelModalProps {
  open: boolean
  onClose: () => void
  onConfirm: (reason: string) => void
}

export function TrainingCancelModal({ open, onClose, onConfirm }: TrainingCancelModalProps) {
  return (
    <ConfirmModal
      open={open}
      onOpenChange={(o) => !o && onClose()}
      icon={CalendarX}
      title="Cancelar treinamento"
      description="O treinamento não é apagado, apenas marcado como cancelado."
      pedirMotivo
      motivoLabel="Motivo do cancelamento *"
      confirmLabel="Cancelar treinamento"
      onConfirm={onConfirm}
    />
  )
}
