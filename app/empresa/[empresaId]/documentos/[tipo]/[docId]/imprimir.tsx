"use client"

import { Printer } from "lucide-react"
import { Button } from "@/components/ui/button"

export function BotaoImprimir() {
  return (
    <Button onClick={() => window.print()} className="no-print">
      <Printer className="w-4 h-4 mr-1" /> Imprimir / salvar PDF
    </Button>
  )
}
