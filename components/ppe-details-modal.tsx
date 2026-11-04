"use client"

import { HardHat, Package, FileText } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Modal, DetailGrid, DetailItem, DetailSection, DetailText, ModalNotice } from "@/components/ui/modal"
import { StatusBadge } from "@/app/dashboard/esocial/components/visual-components"

interface PPEDetailsModalProps {
  ppe: any
  onClose: () => void
}

export function PPEDetailsModal({ ppe, onClose }: PPEDetailsModalProps) {
  if (!ppe) return null
  const estoqueBaixo = Number(ppe.quantity) < Number(ppe.minQuantity) && !ppe.isCancelled

  return (
    <Modal
      open={!!ppe}
      onOpenChange={(o) => !o && onClose()}
      size="md"
      icon={HardHat}
      tone="brand"
      title={ppe.name}
      description={ppe.type}
      aside={ppe.status ? <StatusBadge status={ppe.status} type={ppe.status === "Adequado" ? "success" : "default"} /> : null}
      footer={<Button onClick={onClose}>Fechar</Button>}
    >
      <div className="space-y-6">
        <DetailSection title="Identificação" icon={FileText}>
          <DetailGrid>
            <DetailItem label="Certificado de Aprovação (CA)" value={ppe.ca} mono />
            <DetailItem label="Validade do CA" value={ppe.validity} mono />
            <DetailItem label="Fabricante" value={ppe.manufacturer} />
            <DetailItem label="Empresa" value={ppe.companyName} />
          </DetailGrid>
        </DetailSection>

        <DetailSection title="Estoque" icon={Package}>
          <DetailGrid>
            <DetailItem label="Em estoque" value={ppe.quantity !== undefined ? `${ppe.quantity} unidades` : null} mono />
            <DetailItem label="Mínimo" value={ppe.minQuantity !== undefined ? `${ppe.minQuantity} unidades` : null} mono />
          </DetailGrid>
          {estoqueBaixo && (
            <ModalNotice tone="warning" title="Estoque abaixo do mínimo">
              Providencie a reposição deste EPI.
            </ModalNotice>
          )}
        </DetailSection>

        {ppe.description && (
          <DetailSection title="Descrição">
            <DetailText>{ppe.description}</DetailText>
          </DetailSection>
        )}

        {ppe.isCancelled && ppe.cancelReason && (
          <ModalNotice tone="danger" title="EPI cancelado">
            {ppe.cancelReason}
          </ModalNotice>
        )}
      </div>
    </Modal>
  )
}
