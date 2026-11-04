"use client"

import { UserMinus } from "lucide-react"
import { ConfirmModal } from "@/components/ui/modal"

interface EmployeeCancelModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: (reason: string) => void
  employeeName: string
}

export function EmployeeCancelModal({ open, onOpenChange, onConfirm, employeeName }: EmployeeCancelModalProps) {
  return (
    <ConfirmModal
      open={open}
      onOpenChange={onOpenChange}
      icon={UserMinus}
      title="Inativar funcionário"
      description="O funcionário deixa de aparecer nas listas de ativos. Os dados e eventos dele continuam guardados."
      alvo={employeeName}
      pedirMotivo
      motivoLabel="Motivo da inativação *"
      confirmLabel="Inativar"
      onConfirm={onConfirm}
    />
  )
}
