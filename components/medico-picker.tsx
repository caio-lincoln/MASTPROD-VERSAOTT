"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { db } from "@/lib/data-client"
import { Choice } from "./esocial-form-parts"

export interface MedicoCadastrado {
  id: string
  nome: string
  cpf: string | null
  crm: string
  uf_crm: string
  coordenador_pcmso: boolean
}

/**
 * Escolhe um médico de "Clínicas e médicos" para preencher os campos do formulário.
 * Sem médicos cadastrados, mostra o atalho para o cadastro.
 */
export function MedicoPicker({
  empresaId,
  onPick,
  coordenadores = false,
}: {
  empresaId: string
  onPick: (m: MedicoCadastrado) => void
  /** Mostra primeiro (e rotula) os coordenadores do PCMSO */
  coordenadores?: boolean
}) {
  const [medicos, setMedicos] = useState<MedicoCadastrado[]>([])
  const [escolhido, setEscolhido] = useState("")

  useEffect(() => {
    setEscolhido("")
    if (!empresaId) return setMedicos([])
    db.from("medicos")
      .select("id, nome, cpf, crm, uf_crm, coordenador_pcmso")
      .eq("empresa_id", empresaId)
      .eq("ativo", true)
      .order("nome")
      .then(({ data }) => {
        const lista = (data || []) as MedicoCadastrado[]
        setMedicos(coordenadores ? [...lista].sort((a, b) => Number(b.coordenador_pcmso) - Number(a.coordenador_pcmso)) : lista)
      })
  }, [empresaId, coordenadores])

  if (!empresaId) return null
  if (!medicos.length) {
    return (
      <p className="text-xs text-muted-foreground">
        Dica: cadastre os médicos em{" "}
        <Link href={`/empresa/${empresaId}/saude`} className="text-brand-strong hover:underline" target="_blank">
          Clínicas e médicos
        </Link>{" "}
        para escolher aqui sem digitar o CRM.
      </p>
    )
  }
  return (
    <div className="max-w-md">
      <Choice
        value={escolhido}
        placeholder="Escolher médico cadastrado…"
        onChange={(id) => {
          setEscolhido(id)
          const m = medicos.find((x) => x.id === id)
          if (m) onPick(m)
        }}
        options={medicos.map((m) => [m.id, `${m.nome} · CRM ${m.crm}/${m.uf_crm}${m.coordenador_pcmso ? " · coordenador" : ""}`] as const)}
      />
    </div>
  )
}
