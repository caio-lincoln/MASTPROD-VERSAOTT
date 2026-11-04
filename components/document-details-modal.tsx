"use client"

import { FileText, Download, Tag } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Modal, DetailGrid, DetailItem, DetailSection, DetailText } from "@/components/ui/modal"

interface DocumentDetailsModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  document: any
}

export function DocumentDetailsModal({ open, onOpenChange, document }: DocumentDetailsModalProps) {
  if (!document) return null
  const tags: string[] = [document.category, document.type, ...(document.tags ?? [])].filter(Boolean)

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      icon={FileText}
      tone="brand"
      title={document.name}
      description={document.companyName}
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Fechar
          </Button>
          <Button asChild>
            <a href={`/api/documents/${document.id}`} target="_blank" rel="noopener noreferrer">
              <Download className="w-4 h-4" /> Abrir / baixar
            </a>
          </Button>
        </>
      }
    >
      <div className="space-y-6">
        {document.description && <DetailText>{document.description}</DetailText>}

        <DetailSection title="Arquivo" icon={FileText}>
          <DetailGrid>
            <DetailItem label="Empresa" value={document.companyName} />
            <DetailItem label="Tamanho" value={document.size} mono />
            <DetailItem label="Enviado em" value={document.date ? new Date(document.date).toLocaleDateString("pt-BR") : null} mono />
            <DetailItem label="Enviado por" value={document.uploadedBy} />
          </DetailGrid>
        </DetailSection>

        {tags.length > 0 && (
          <DetailSection title="Classificação" icon={Tag}>
            <div className="flex flex-wrap gap-2">
              {tags.map((t, i) => (
                <span key={`${t}-${i}`} className="px-2.5 py-0.5 rounded-full text-xs bg-muted text-muted-foreground ring-1 ring-inset ring-border">
                  {t}
                </span>
              ))}
            </div>
          </DetailSection>
        )}
      </div>
    </Modal>
  )
}
