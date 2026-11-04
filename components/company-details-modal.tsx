"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Building2, MapPin, Phone, KeyRound, FileText } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Modal, DetailGrid, DetailItem, DetailSection, DetailText, ModalNotice } from "@/components/ui/modal"
import { StatusBadge } from "@/app/dashboard/esocial/components/visual-components"
import type { Certificate } from "@/lib/esocial/events/types"
import { getDefaultCompanyCertificate } from "@/lib/esocial/events/repository"

interface CompanyDetailsModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  company: any
}

const fmt = (v: string | null | undefined) => {
  if (!v) return null
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? v : d.toLocaleDateString("pt-BR")
}

export function CompanyDetailsModal({ open, onOpenChange, company }: CompanyDetailsModalProps) {
  const [cert, setCert] = useState<Certificate | null>(null)
  const [certCarregando, setCertCarregando] = useState(false)

  useEffect(() => {
    setCert(null)
    if (!open || !company?.id) return
    setCertCarregando(true)
    getDefaultCompanyCertificate(company.id as string)
      .then(setCert)
      .catch(() => setCert(null))
      .finally(() => setCertCarregando(false))
  }, [open, company?.id])

  if (!company) return null

  const vencido = cert?.valid_to ? new Date(cert.valid_to).getTime() < Date.now() : false
  const endereco = [company.address, [company.city, company.state].filter(Boolean).join(" - ")].filter(Boolean).join(", ")

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      icon={Building2}
      tone="brand"
      title={company.name}
      description={`CNPJ ${company.cnpj}`}
      aside={company.status ? <StatusBadge status={company.status} /> : null}
      footer={<Button onClick={() => onOpenChange(false)}>Fechar</Button>}
    >
      <div className="space-y-6">
        <DetailSection title="Identificação" icon={FileText}>
          <DetailGrid>
            <DetailItem label="Razão social" value={company.name} full />
            <DetailItem label="CNPJ" value={company.cnpj} mono />
            <DetailItem label="CNAE" value={company.cnae} mono />
            <DetailItem label="Natureza jurídica" value={company.legalNature} />
            <DetailItem label="Classificação tributária" value={company.taxClassification} />
            <DetailItem label="Início da validade (S-1000)" value={fmt(company.validityStartDate)} />
            <DetailItem label="Funcionários" value={company.employees} mono />
          </DetailGrid>
          {company.activityDescription && <DetailText>{company.activityDescription}</DetailText>}
        </DetailSection>

        <DetailSection title="Certificado digital" icon={KeyRound}>
          {certCarregando ? (
            <p className="text-sm text-muted-foreground">Carregando…</p>
          ) : cert ? (
            <DetailGrid>
              <DetailItem label="Certificado" value={cert.name} full />
              <DetailItem label="Válido de" value={fmt(cert.valid_from)} />
              <DetailItem
                label="Válido até"
                value={
                  <span className={vencido ? "text-destructive font-medium" : "text-success font-medium"}>
                    {fmt(cert.valid_to)}
                    {vencido ? " (vencido)" : ""}
                  </span>
                }
              />
            </DetailGrid>
          ) : (
            <ModalNotice tone="warning" title="Sem certificado cadastrado">
              Cadastre em{" "}
              <Link href="/dashboard/settings" className="underline font-medium">
                Configurações
              </Link>{" "}
              para enviar eventos.
            </ModalNotice>
          )}
        </DetailSection>

        <DetailSection title="Endereço" icon={MapPin}>
          <DetailGrid>
            <DetailItem label="Endereço" value={endereco} full />
          </DetailGrid>
        </DetailSection>

        <DetailSection title="Contato" icon={Phone}>
          <DetailGrid>
            <DetailItem label="Telefone" value={company.phone} />
            <DetailItem label="E-mail" value={company.email} />
            <DetailItem label="Responsável" value={company.responsible} full />
          </DetailGrid>
        </DetailSection>

        {company.fromESocial && <ModalNotice tone="info">Dados do empregador vindos do eSocial (S-1000).</ModalNotice>}
      </div>
    </Modal>
  )
}
