"use client"

import { Trash2 } from "lucide-react"
import { ConfirmModal } from "@/components/ui/modal"

interface RiskDeleteModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
  riskName: string
  loading?: boolean
}

export function RiskDeleteModal({ open, onOpenChange, onConfirm, riskName }: RiskDeleteModalProps) {
  return (
    <ConfirmModal
      open={open}
      onOpenChange={onOpenChange}
      icon={Trash2}
      title="Excluir risco"
      description="O risco é removido do inventário. Esta ação não pode ser desfeita."
      alvo={riskName}
      confirmLabel="Excluir risco"
      onConfirm={() => onConfirm()}
    />
  )
}
