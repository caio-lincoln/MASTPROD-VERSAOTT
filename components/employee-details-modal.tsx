"use client"

import { useEffect, useState } from "react"
import { User, Briefcase, Phone, Layers } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Modal, DetailGrid, DetailItem, DetailSection, ModalNotice } from "@/components/ui/modal"
import { StatusBadge } from "@/app/dashboard/esocial/components/visual-components"
import { db } from "@/lib/data-client"

interface EmployeeDetailsModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  employee: any
  companyName: string
}

interface Vinculo {
  matricula: string | null
  cod_categoria: string | null
  cargo: string | null
  data_admissao: string | null
  data_desligamento: string | null
  status: string
}

const fmtData = (d: string | null | undefined) => (d ? String(d).slice(0, 10).split("-").reverse().join("/") : null)
const fmtCpf = (cpf: string) => {
  const d = String(cpf || "").replace(/\D/g, "")
  return d.length === 11 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : cpf
}

export function EmployeeDetailsModal({ open, onOpenChange, employee, companyName }: EmployeeDetailsModalProps) {
  const [vinculos, setVinculos] = useState<Vinculo[]>([])

  useEffect(() => {
    setVinculos([])
    if (!open || !employee?.id) return
    db.from("funcionario_vinculos")
      .select("matricula, cod_categoria, cargo, data_admissao, data_desligamento, status")
      .eq("funcionario_id", employee.id)
      .order("data_admissao", { ascending: false })
      .then(({ data }) => setVinculos((data || []) as Vinculo[]))
  }, [open, employee?.id])

  if (!employee) return null

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      icon={User}
      title={employee.name}
      description={companyName}
      aside={<StatusBadge status={employee.status} />}
      footer={<Button onClick={() => onOpenChange(false)}>Fechar</Button>}
    >
      <div className="space-y-6">
        <DetailSection title="Dados pessoais" icon={User}>
          <DetailGrid>
            <DetailItem label="CPF" value={fmtCpf(employee.cpf)} mono />
            <DetailItem label="Nascimento" value={fmtData(employee.birthDate)} mono />
          </DetailGrid>
        </DetailSection>

        <DetailSection title="Trabalho" icon={Briefcase}>
          <DetailGrid>
            <DetailItem label="Matrícula principal" value={employee.matricula} mono />
            <DetailItem label="Admissão" value={fmtData(employee.admission)} mono />
            <DetailItem label="Cargo" value={employee.position} />
            <DetailItem label="Setor" value={employee.department} />
          </DetailGrid>
        </DetailSection>

        {vinculos.length > 0 && (
          <DetailSection title={`Vínculos no eSocial (${vinculos.length})`} icon={Layers}>
            <ul className="divide-y divide-border rounded-lg border border-border bg-card">
              {vinculos.map((v, i) => (
                <li key={`${v.matricula}-${i}`} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-foreground">
                      Matrícula {v.matricula ?? "—"}
                      {v.cod_categoria && <span className="text-muted-foreground font-normal"> · categoria {v.cod_categoria}</span>}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {v.cargo ?? "Cargo não informado"}
                      {v.data_admissao && ` · admitido em ${fmtData(v.data_admissao)}`}
                      {v.data_desligamento && ` · desligado em ${fmtData(v.data_desligamento)}`}
                    </p>
                  </div>
                  <StatusBadge status={v.status === "ativo" ? "Ativo" : "Inativo"} />
                </li>
              ))}
            </ul>
          </DetailSection>
        )}

        <DetailSection title="Contato e endereço" icon={Phone}>
          <DetailGrid>
            <DetailItem label="E-mail" value={employee.email} />
            <DetailItem label="Telefone" value={employee.phone} />
            <DetailItem label="Endereço" value={employee.address} full />
          </DetailGrid>
        </DetailSection>

        {employee.status === "Cancelado" && employee.cancelReason && (
          <ModalNotice tone="danger" title="Funcionário inativado">
            {employee.cancelReason}
          </ModalNotice>
        )}
      </div>
    </Modal>
  )
}
