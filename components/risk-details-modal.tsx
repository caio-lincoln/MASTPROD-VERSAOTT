"use client"

import { AlertTriangle, FileText, ShieldCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Modal, DetailGrid, DetailItem, DetailSection, DetailText } from "@/components/ui/modal"
import { StatusBadge } from "@/app/dashboard/esocial/components/visual-components"

interface RiskDetailsModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  risk: any
}

const NIVEL: Record<string, "error" | "warning" | "success" | "info" | "default"> = {
  Crítico: "error",
  Alto: "error",
  Alta: "error",
  Médio: "warning",
  Média: "warning",
  Baixo: "success",
  Baixa: "success",
}

export function RiskDetailsModal({ open, onOpenChange, risk }: RiskDetailsModalProps) {
  if (!risk) return null

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      icon={AlertTriangle}
      tone="danger"
      title={risk.name}
      description={risk.companyName}
      aside={risk.status ? <StatusBadge status={risk.status} /> : null}
      footer={<Button onClick={() => onOpenChange(false)}>Fechar</Button>}
    >
      <div className="space-y-6">
        <div className="flex flex-wrap gap-2">
          {risk.type && <StatusBadge status={`Tipo: ${risk.type}`} type="default" />}
          {risk.severity && <StatusBadge status={`Severidade: ${risk.severity}`} type={NIVEL[risk.severity] ?? "default"} />}
          {risk.probability && <StatusBadge status={`Probabilidade: ${risk.probability}`} type={NIVEL[risk.probability] ?? "default"} />}
        </div>

        <DetailSection title="Caracterização" icon={FileText}>
          <DetailGrid>
            <DetailItem label="Setor" value={risk.sector} />
            <DetailItem label="Fonte geradora" value={risk.source} />
            <DetailItem
              label="Identificado em"
              value={risk.identifiedDate ? new Date(risk.identifiedDate).toLocaleDateString("pt-BR") : null}
              mono
            />
            <DetailItem label="Responsável" value={risk.responsibleName} />
          </DetailGrid>
          {risk.description && <DetailText>{risk.description}</DetailText>}
        </DetailSection>

        {risk.consequences && (
          <DetailSection title="Possíveis consequências">
            <DetailText>{risk.consequences}</DetailText>
          </DetailSection>
        )}

        <DetailSection title="Medidas de controle" icon={ShieldCheck}>
          <DetailText>{risk.measures || "Nenhuma medida informada."}</DetailText>
        </DetailSection>
      </div>
    </Modal>
  )
}
