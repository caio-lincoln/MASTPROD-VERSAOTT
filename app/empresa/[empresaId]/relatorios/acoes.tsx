"use client"

import { Printer, Download } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { LinhaRelatorio } from "@/lib/server/relatorio"

const SITUACAO: Record<string, string> = {
  pendente: "Não enviado",
  rascunho: "Não enviado",
  validado: "Não enviado",
  enviado: "Aguardando retorno",
  processando: "Aguardando retorno",
  processado: "Aceito",
  erro: "Com erro",
  rejeitado: "Recusado",
  excluido: "Excluído",
  retificado: "Substituído",
}

const dataBR = (d: string | null) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "")

/** Planilha no padrão do Excel em português (separador ";" e acentos preservados). */
function baixarPlanilha(linhas: LinhaRelatorio[], nome: string) {
  const campo = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""').replace(/\r?\n/g, " ")}"`
  const cab = ["Trabalhador", "Matrícula", "Evento", "Retificação", "Data", "Início da condição", "Situação", "Motivo", "Agentes (código)", "Agentes (descrição)", "Responsável", "Órgão de classe", "Recibo", "Origem"]
  const corpo = linhas.map((l) =>
    [
      l.trabalhador,
      l.matricula,
      l.tipo,
      l.retificacao ? "Sim" : "Não",
      dataBR(l.data),
      dataBR(l.inicioCondicao),
      SITUACAO[l.status] ?? l.status,
      l.motivo,
      l.agentes.map((a) => a.codigo).join(", "),
      l.agentes.map((a) => a.descricao).join(" | "),
      l.responsaveis.map((p) => p.nome).join("; "),
      l.responsaveis.map((p) => p.orgao ?? "").join("; "),
      l.recibo,
      l.origem === "esocial" ? "Histórico importado" : "Plataforma",
    ]
      .map(campo)
      .join(";")
  )
  const csv = "﻿" + [cab.map(campo).join(";"), ...corpo].join("\r\n")
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }))
  const a = document.createElement("a")
  a.href = url
  a.download = `${nome}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

export function AcoesRelatorio({ linhas, nomeArquivo }: { linhas: LinhaRelatorio[]; nomeArquivo: string }) {
  return (
    <div className="no-print flex flex-col sm:flex-row gap-2">
      <Button variant="outline" onClick={() => baixarPlanilha(linhas, nomeArquivo)} disabled={!linhas.length}>
        <Download className="w-4 h-4" /> Exportar planilha
      </Button>
      <Button onClick={() => window.print()}>
        <Printer className="w-4 h-4" /> Imprimir / salvar PDF
      </Button>
    </div>
  )
}
