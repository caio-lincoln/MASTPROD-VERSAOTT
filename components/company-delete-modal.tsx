"use client"

import { Trash2 } from "lucide-react"
import { ConfirmModal } from "@/components/ui/modal"

interface CompanyDeleteModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
  companyName: string
  loading?: boolean
}

export function CompanyDeleteModal({ open, onOpenChange, onConfirm, companyName }: CompanyDeleteModalProps) {
  return (
    <ConfirmModal
      open={open}
      onOpenChange={onOpenChange}
      icon={Trash2}
      title="Excluir empresa"
      description="Também são removidos os funcionários, vínculos, eventos do eSocial, riscos, EPIs e treinamentos desta empresa. Esta ação não pode ser desfeita."
      alvo={companyName}
      confirmLabel="Excluir empresa e dados"
      onConfirm={() => onConfirm()}
    />
  )
}
