"use client"

import { GraduationCap, Users, Building2, FileText } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Modal, DetailGrid, DetailItem, DetailSection, DetailText, ModalNotice } from "@/components/ui/modal"
import { StatusBadge } from "@/app/dashboard/esocial/components/visual-components"

interface TrainingDetailsModalProps {
  training: any
  open: boolean
  onClose: () => void
}

const ROTULO_STATUS: Record<string, { texto: string; tipo: "success" | "warning" | "info" | "error" | "default" }> = {
  concluido: { texto: "Concluído", tipo: "success" },
  em_andamento: { texto: "Em andamento", tipo: "warning" },
  agendado: { texto: "Agendado", tipo: "info" },
  cancelado: { texto: "Cancelado", tipo: "error" },
}

export function TrainingDetailsModal({ training, open, onClose }: TrainingDetailsModalProps) {
  if (!training) return null
  const st = ROTULO_STATUS[training.status] ?? { texto: training.status, tipo: "default" as const }
  const funcionarios: any[] = training.employees ?? []
  const empresas: any[] = training.companies ?? []

  return (
    <Modal
      open={open}
      onOpenChange={(o) => !o && onClose()}
      size="lg"
      icon={GraduationCap}
      tone="brand"
      title={training.name}
      description={training.companyName}
      aside={training.status ? <StatusBadge status={st.texto} type={st.tipo} /> : null}
      footer={<Button onClick={onClose}>Fechar</Button>}
    >
      <div className="space-y-6">
        <DetailSection title="Informações gerais" icon={FileText}>
          <DetailGrid>
            <DetailItem label="Instrutor" value={training.instructor} />
            <DetailItem label="Data" value={training.date} mono />
            <DetailItem label="Carga horária" value={training.duration} />
            <DetailItem label="Situação" value={st.texto} />
          </DetailGrid>
          {training.description && <DetailText>{training.description}</DetailText>}
        </DetailSection>

        {funcionarios.length > 0 && (
          <DetailSection title={`Participantes (${funcionarios.length})`} icon={Users}>
            <ul className="divide-y divide-border rounded-lg border border-border bg-card max-h-72 overflow-y-auto">
              {funcionarios.map((f) => (
                <li key={f.id} className="px-4 py-2.5">
                  <p className="text-sm font-medium text-foreground">{f.name}</p>
                  {(f.position || f.department) && (
                    <p className="text-xs text-muted-foreground">{[f.position, f.department].filter(Boolean).join(" · ")}</p>
                  )}
                </li>
              ))}
            </ul>
          </DetailSection>
        )}

        {empresas.length > 0 && (
          <DetailSection title={`Empresas (${empresas.length})`} icon={Building2}>
            <ul className="divide-y divide-border rounded-lg border border-border bg-card">
              {empresas.map((c) => (
                <li key={c.id} className="px-4 py-2.5">
                  <p className="text-sm font-medium text-foreground">{c.name}</p>
                  {c.cnpj && <p className="text-xs text-muted-foreground">CNPJ {c.cnpj}</p>}
                </li>
              ))}
            </ul>
          </DetailSection>
        )}

        {training.cancelReason && (
          <ModalNotice tone="danger" title="Motivo do cancelamento">
            {training.cancelReason}
          </ModalNotice>
        )}
      </div>
    </Modal>
  )
}
