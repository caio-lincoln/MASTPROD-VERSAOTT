"use client"

import { useCallback, useEffect, useState } from "react"
import { useParams } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Pencil, Plus, Save, X, Building, Stethoscope } from "lucide-react"
import { toast } from "sonner"
import { DashboardHeader } from "@/components/visual-components"
import { Choice, Field, TextInput, UFS } from "@/components/esocial-form-parts"
import { db } from "@/lib/data-client"

/**
 * Clínicas e médicos da empresa: o médico coordenador do PCMSO (respMonit do S-2220) e os
 * examinadores que emitem ASO e laudo toxicológico. Ficam disponíveis para escolher nos
 * formulários do S-2220 e do S-2221, sem digitar CRM de novo.
 */

interface Clinica {
  id?: string
  nome: string
  cnpj: string | null
  telefone: string | null
  email: string | null
  endereco: string | null
  municipio: string | null
  uf: string | null
  observacoes: string | null
  ativo: boolean
}

interface Medico {
  id?: string
  clinica_id: string | null
  nome: string
  cpf: string | null
  crm: string
  uf_crm: string
  coordenador_pcmso: boolean
  telefone: string | null
  email: string | null
  ativo: boolean
}

const novaClinica = (): Clinica => ({ nome: "", cnpj: "", telefone: "", email: "", endereco: "", municipio: "", uf: "", observacoes: "", ativo: true })
const novoMedico = (): Medico => ({ clinica_id: null, nome: "", cpf: "", crm: "", uf_crm: "", coordenador_pcmso: false, telefone: "", email: "", ativo: true })
const vazio = (v: string | null | undefined) => (v?.trim() ? v.trim() : null)

export default function SaudePage() {
  const { empresaId } = useParams<{ empresaId: string }>()
  const [clinicas, setClinicas] = useState<Clinica[]>([])
  const [medicos, setMedicos] = useState<Medico[]>([])
  const [editClin, setEditClin] = useState<Clinica | null>(null)
  const [editMed, setEditMed] = useState<Medico | null>(null)

  const carregar = useCallback(async () => {
    const [{ data: c }, { data: m }] = await Promise.all([
      db.from("clinicas").select("*").eq("empresa_id", empresaId).order("nome"),
      db.from("medicos").select("*").eq("empresa_id", empresaId).order("nome"),
    ])
    setClinicas(c || [])
    setMedicos(m || [])
  }, [empresaId])

  useEffect(() => {
    carregar()
  }, [carregar])

  const salvarClinica = async () => {
    if (!editClin) return
    const c = editClin
    const valores = {
      empresa_id: empresaId,
      nome: c.nome.trim(),
      cnpj: vazio(c.cnpj)?.replace(/[^0-9A-Za-z]/g, "").toUpperCase() ?? null,
      telefone: vazio(c.telefone),
      email: vazio(c.email),
      endereco: vazio(c.endereco),
      municipio: vazio(c.municipio),
      uf: c.uf || null,
      observacoes: vazio(c.observacoes),
      ativo: c.ativo,
    }
    if (!valores.nome) return toast.error("Informe o nome da clínica.")
    if (valores.cnpj && valores.cnpj.length !== 14) return toast.error("CNPJ da clínica deve ter 14 caracteres.")
    const { error } = c.id ? await db.from("clinicas").update(valores).eq("id", c.id) : await db.from("clinicas").insert(valores)
    if (error) return toast.error(error.message)
    toast.success("Clínica salva.")
    setEditClin(null)
    carregar()
  }

  const salvarMedico = async () => {
    if (!editMed) return
    const m = editMed
    const valores = {
      empresa_id: empresaId,
      clinica_id: m.clinica_id || null,
      nome: m.nome.trim(),
      cpf: vazio(m.cpf)?.replace(/\D/g, "") ?? null,
      crm: m.crm.trim(),
      uf_crm: m.uf_crm,
      coordenador_pcmso: m.coordenador_pcmso,
      telefone: vazio(m.telefone),
      email: vazio(m.email),
      ativo: m.ativo,
    }
    if (valores.nome.length < 2 || !valores.crm || !valores.uf_crm) return toast.error("Informe nome, CRM e UF do CRM.")
    if (valores.crm.length > 10) return toast.error("CRM com mais de 10 caracteres.")
    if (valores.cpf && valores.cpf.length !== 11) return toast.error("CPF deve ter 11 dígitos.")
    const { error } = m.id ? await db.from("medicos").update(valores).eq("id", m.id) : await db.from("medicos").insert(valores)
    if (error) return toast.error(error.message.includes("medicos_empresa_id_crm_uf_crm") ? "Já existe um médico com este CRM nesta empresa." : error.message)
    toast.success("Médico salvo.")
    setEditMed(null)
    carregar()
  }

  const nomeClinica = (id: string | null) => clinicas.find((c) => c.id === id)?.nome ?? "—"
  const coordenadores = medicos.filter((m) => m.coordenador_pcmso && m.ativo).length

  return (
    <div className="space-y-6">
      <DashboardHeader title="Clínicas e médicos" subtitle="Médico coordenador do PCMSO, examinadores e clínicas que atendem a empresa" />

      <section className="p-6 rounded-xl bg-card border border-border space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h3 className="text-lg font-semibold flex items-center gap-2"><Stethoscope className="w-5 h-5 text-muted-foreground" /> Médicos</h3>
            <p className="text-sm text-muted-foreground">
              Escolhidos nos formulários do S-2220 (ASO) e do S-2221 (toxicológico).
              {coordenadores === 0 && medicos.length > 0 && <span className="text-warning"> Nenhum marcado como coordenador do PCMSO.</span>}
            </p>
          </div>
          <Button size="sm" variant="outline" onClick={() => setEditMed(novoMedico())}>
            <Plus className="w-4 h-4 mr-1" /> Novo médico
          </Button>
        </div>

        {editMed && (
          <div className="grid grid-cols-1 md:grid-cols-6 gap-3 p-4 rounded-lg border border-primary/30 bg-primary/5">
            <Field label="Nome *" className="md:col-span-3">
              <TextInput value={editMed.nome} maxLength={70} onChange={(e) => setEditMed({ ...editMed, nome: e.target.value })} />
            </Field>
            <Field label="CRM *">
              <TextInput value={editMed.crm} maxLength={10} onChange={(e) => setEditMed({ ...editMed, crm: e.target.value })} />
            </Field>
            <Field label="UF do CRM *">
              <Choice value={editMed.uf_crm} onChange={(v) => setEditMed({ ...editMed, uf_crm: v })} options={UFS.map((u) => [u, u] as const)} />
            </Field>
            <Field label="CPF">
              <TextInput value={editMed.cpf ?? ""} onChange={(e) => setEditMed({ ...editMed, cpf: e.target.value })} />
            </Field>
            <Field label="Função *" className="md:col-span-2">
              <Choice
                value={editMed.coordenador_pcmso ? "1" : "0"}
                onChange={(v) => setEditMed({ ...editMed, coordenador_pcmso: v === "1" })}
                options={[["0", "Examinador (emite ASO)"], ["1", "Coordenador do PCMSO"]]}
              />
            </Field>
            <Field label="Clínica" className="md:col-span-2">
              <Choice
                value={editMed.clinica_id ?? "nenhuma"}
                onChange={(v) => setEditMed({ ...editMed, clinica_id: v === "nenhuma" ? null : v })}
                options={[["nenhuma", "Nenhuma"], ...clinicas.filter((c) => c.ativo || c.id === editMed.clinica_id).map((c) => [c.id!, c.nome] as const)]}
              />
            </Field>
            <Field label="Situação">
              <Choice value={editMed.ativo ? "1" : "0"} onChange={(v) => setEditMed({ ...editMed, ativo: v === "1" })} options={[["1", "Ativo"], ["0", "Inativo"]]} />
            </Field>
            <Field label="Telefone">
              <TextInput value={editMed.telefone ?? ""} onChange={(e) => setEditMed({ ...editMed, telefone: e.target.value })} />
            </Field>
            <Field label="E-mail" className="md:col-span-2">
              <TextInput type="email" value={editMed.email ?? ""} onChange={(e) => setEditMed({ ...editMed, email: e.target.value })} />
            </Field>
            <div className="md:col-span-3 flex items-end justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => setEditMed(null)}><X className="w-4 h-4 mr-1" /> Cancelar</Button>
              <Button size="sm" onClick={salvarMedico}><Save className="w-4 h-4 mr-1" /> Salvar</Button>
            </div>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted-foreground bg-muted">
              <tr><th className="p-2">Nome</th><th className="p-2">CRM</th><th className="p-2">Função</th><th className="p-2">Clínica</th><th className="p-2">Situação</th><th className="p-2" /></tr>
            </thead>
            <tbody>
              {medicos.map((m) => (
                <tr key={m.id} className="border-t border-border">
                  <td className="p-2">{m.nome}</td>
                  <td className="p-2 tabular-nums">{m.crm}/{m.uf_crm}</td>
                  <td className="p-2">{m.coordenador_pcmso ? "Coordenador do PCMSO" : "Examinador"}</td>
                  <td className="p-2">{nomeClinica(m.clinica_id)}</td>
                  <td className="p-2">{m.ativo ? "Ativo" : "Inativo"}</td>
                  <td className="p-2 text-right">
                    <Button size="sm" variant="ghost" onClick={() => setEditMed(m)} aria-label={`Editar ${m.nome}`}><Pencil className="w-4 h-4" /></Button>
                  </td>
                </tr>
              ))}
              {!medicos.length && <tr><td colSpan={6} className="p-3 text-muted-foreground">Nenhum médico cadastrado.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <section className="p-6 rounded-xl bg-card border border-border space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h3 className="text-lg font-semibold flex items-center gap-2"><Building className="w-5 h-5 text-muted-foreground" /> Clínicas</h3>
            <p className="text-sm text-muted-foreground">Clínicas credenciadas para os exames ocupacionais.</p>
          </div>
          <Button size="sm" variant="outline" onClick={() => setEditClin(novaClinica())}>
            <Plus className="w-4 h-4 mr-1" /> Nova clínica
          </Button>
        </div>

        {editClin && (
          <div className="grid grid-cols-1 md:grid-cols-6 gap-3 p-4 rounded-lg border border-primary/30 bg-primary/5">
            <Field label="Nome *" className="md:col-span-3">
              <TextInput value={editClin.nome} onChange={(e) => setEditClin({ ...editClin, nome: e.target.value })} />
            </Field>
            <Field label="CNPJ" className="md:col-span-2">
              <TextInput value={editClin.cnpj ?? ""} onChange={(e) => setEditClin({ ...editClin, cnpj: e.target.value })} />
            </Field>
            <Field label="Situação">
              <Choice value={editClin.ativo ? "1" : "0"} onChange={(v) => setEditClin({ ...editClin, ativo: v === "1" })} options={[["1", "Ativa"], ["0", "Inativa"]]} />
            </Field>
            <Field label="Endereço" className="md:col-span-3">
              <TextInput value={editClin.endereco ?? ""} onChange={(e) => setEditClin({ ...editClin, endereco: e.target.value })} />
            </Field>
            <Field label="Município" className="md:col-span-2">
              <TextInput value={editClin.municipio ?? ""} onChange={(e) => setEditClin({ ...editClin, municipio: e.target.value })} />
            </Field>
            <Field label="UF">
              <Choice value={editClin.uf ?? ""} onChange={(v) => setEditClin({ ...editClin, uf: v })} options={UFS.map((u) => [u, u] as const)} />
            </Field>
            <Field label="Telefone" className="md:col-span-2">
              <TextInput value={editClin.telefone ?? ""} onChange={(e) => setEditClin({ ...editClin, telefone: e.target.value })} />
            </Field>
            <Field label="E-mail" className="md:col-span-2">
              <TextInput type="email" value={editClin.email ?? ""} onChange={(e) => setEditClin({ ...editClin, email: e.target.value })} />
            </Field>
            <Field label="Observações" className="md:col-span-2">
              <TextInput value={editClin.observacoes ?? ""} onChange={(e) => setEditClin({ ...editClin, observacoes: e.target.value })} placeholder="Horário, exames atendidos…" />
            </Field>
            <div className="md:col-span-6 flex justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => setEditClin(null)}><X className="w-4 h-4 mr-1" /> Cancelar</Button>
              <Button size="sm" onClick={salvarClinica}><Save className="w-4 h-4 mr-1" /> Salvar</Button>
            </div>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted-foreground bg-muted">
              <tr><th className="p-2">Nome</th><th className="p-2">CNPJ</th><th className="p-2">Município</th><th className="p-2">Contato</th><th className="p-2">Médicos</th><th className="p-2">Situação</th><th className="p-2" /></tr>
            </thead>
            <tbody>
              {clinicas.map((c) => (
                <tr key={c.id} className="border-t border-border">
                  <td className="p-2">{c.nome}</td>
                  <td className="p-2 tabular-nums">{c.cnpj ?? "—"}</td>
                  <td className="p-2">{c.municipio ? `${c.municipio}${c.uf ? `/${c.uf}` : ""}` : "—"}</td>
                  <td className="p-2">{c.telefone ?? c.email ?? "—"}</td>
                  <td className="p-2">{medicos.filter((m) => m.clinica_id === c.id).length}</td>
                  <td className="p-2">{c.ativo ? "Ativa" : "Inativa"}</td>
                  <td className="p-2 text-right">
                    <Button size="sm" variant="ghost" onClick={() => setEditClin(c)} aria-label={`Editar ${c.nome}`}><Pencil className="w-4 h-4" /></Button>
                  </td>
                </tr>
              ))}
              {!clinicas.length && <tr><td colSpan={7} className="p-3 text-muted-foreground">Nenhuma clínica cadastrada.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
