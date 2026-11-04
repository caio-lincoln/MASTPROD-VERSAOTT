"use client"

import type React from "react"
import { useCallback, useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { MODAL_RESPONSIVO } from "@/components/ui/modal"
import { ShieldCheck, ShieldAlert, ShieldX, Upload, KeyRound, Server, FileCode2, Building2 } from "lucide-react"
import { toast } from "sonner"
import { DashboardHeader } from "@/app/dashboard/esocial/components/visual-components"
import { db } from "@/lib/data-client"
import { cn } from "@/lib/utils"

interface Props {
  environment: "production" | "homologation"
  leiaute: string
  verProc: string
}

interface Empresa {
  id: string
  razao_social: string
  cnpj: string
}

interface Certificado {
  id: string
  name: string
  valid_from: string | null
  valid_to: string | null
}

interface Vinculo {
  company_id: string
  is_default: boolean
  certificate: Certificado | null
}

const DIA = 24 * 60 * 60 * 1000
const fmt = (d: string | null) => (d ? new Date(d).toLocaleDateString("pt-BR") : "—")

type Situacao = { tipo: "ok" | "alerta" | "vencido" | "sem"; titulo: string; detalhe: string }

function situacao(cert: Certificado | null): Situacao {
  if (!cert) return { tipo: "sem", titulo: "Sem certificado", detalhe: "Cadastre para poder enviar eventos" }
  if (!cert.valid_to) return { tipo: "ok", titulo: "Ativo", detalhe: "Validade não informada" }
  const dias = Math.floor((new Date(cert.valid_to).getTime() - Date.now()) / DIA)
  if (dias < 0) return { tipo: "vencido", titulo: "Vencido", detalhe: `Venceu em ${fmt(cert.valid_to)}` }
  if (dias <= 30) return { tipo: "alerta", titulo: `Vence em ${dias} dia${dias === 1 ? "" : "s"}`, detalhe: `Ativo até ${fmt(cert.valid_to)}` }
  return { tipo: "ok", titulo: "Ativo", detalhe: `Até ${fmt(cert.valid_to)}` }
}

const ESTILO = {
  ok: { icon: ShieldCheck, chip: "bg-success/10 text-success ring-success/20", iconBox: "bg-success/10 text-success" },
  alerta: { icon: ShieldAlert, chip: "bg-warning/10 text-warning ring-warning/25", iconBox: "bg-warning/10 text-warning" },
  vencido: { icon: ShieldX, chip: "bg-destructive/10 text-destructive ring-destructive/20", iconBox: "bg-destructive/10 text-destructive" },
  sem: { icon: ShieldX, chip: "bg-muted text-muted-foreground ring-border", iconBox: "bg-muted text-muted-foreground" },
}

/** Certificado em uso: o padrão vigente ou, se ele venceu, outro vigente (mesma regra do servidor). */
function certificadoEmUso(vinculos: Vinculo[]): Certificado | null {
  const certs = vinculos
    .filter((v) => v.certificate)
    .sort((a, b) => Number(b.is_default) - Number(a.is_default) || (b.certificate!.valid_to ?? "").localeCompare(a.certificate!.valid_to ?? ""))
  const vigente = certs.find((v) => !v.certificate!.valid_to || new Date(v.certificate!.valid_to).getTime() > Date.now())
  return (vigente ?? certs[0])?.certificate ?? null
}

export default function SettingsContent({ environment, leiaute, verProc }: Props) {
  const [empresas, setEmpresas] = useState<Empresa[]>([])
  const [vinculos, setVinculos] = useState<Vinculo[]>([])
  const [carregando, setCarregando] = useState(true)
  const [alvo, setAlvo] = useState<Empresa | null>(null)

  const carregar = useCallback(async () => {
    const { data: emps } = await db.from("empresas").select("id, razao_social, cnpj").order("razao_social")
    const lista = (emps || []) as Empresa[]
    setEmpresas(lista)
    if (lista.length) {
      const { data } = await db
        .from("company_certificates")
        .select("company_id, is_default, certificate:certificates(id, name, valid_from, valid_to)")
        .in("company_id", lista.map((e) => e.id))
      setVinculos((data || []) as Vinculo[])
    }
    setCarregando(false)
  }, [])

  useEffect(() => {
    carregar()
  }, [carregar])

  const versaoLeiaute = `S-${leiaute.match(/(\d+)_(\d+)/)?.slice(1, 3).map(Number).join(".") ?? leiaute}`

  return (
    <div className="space-y-8">
      <DashboardHeader title="Configurações" subtitle="Certificados digitais das empresas e informações do ambiente de envio." />

      <section className="bg-card border border-border rounded-xl shadow-card">
        <div className="px-6 py-5 border-b border-border flex items-start gap-4">
          <div className="w-10 h-10 rounded-lg bg-brand-soft flex items-center justify-center shrink-0">
            <KeyRound className="w-5 h-5 text-brand-strong" strokeWidth={1.75} />
          </div>
          <div>
            <h2 className="text-base font-semibold text-foreground">Certificados digitais</h2>
            <p className="text-sm text-muted-foreground mt-0.5 max-w-3xl">
              Cadastre o certificado A1 (.pfx ou .p12) uma única vez. Ele fica ativo automaticamente para enviar e consultar
              eventos até a data de validade, sem pedir a senha de novo. O sistema avisa 30 dias antes de vencer.
            </p>
          </div>
        </div>

        {carregando ? (
          <p className="px-6 py-10 text-sm text-muted-foreground">Carregando…</p>
        ) : !empresas.length ? (
          <div className="px-6 py-12 text-center">
            <Building2 className="w-8 h-8 text-muted-foreground mx-auto mb-3" strokeWidth={1.5} />
            <p className="text-sm font-medium text-foreground">Nenhuma empresa cadastrada</p>
            <p className="text-sm text-muted-foreground mt-1">Cadastre a empresa em Empresas para depois vincular o certificado.</p>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {empresas.map((e) => {
              const cert = certificadoEmUso(vinculos.filter((v) => v.company_id === e.id))
              const s = situacao(cert)
              const est = ESTILO[s.tipo]
              const Icon = est.icon
              return (
                <li key={e.id} className="px-6 py-4 flex flex-col sm:flex-row sm:items-center gap-4">
                  <div className="flex items-center gap-4 min-w-0 flex-1">
                    <div className={cn("w-10 h-10 rounded-full flex items-center justify-center shrink-0", est.iconBox)}>
                      <Icon className="w-5 h-5" strokeWidth={1.75} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">{e.razao_social}</p>
                      <p className="text-xs text-muted-foreground tabular-nums">CNPJ {e.cnpj}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 sm:justify-end">
                    <div className="text-left sm:text-right">
                      <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset", est.chip)}>
                        {s.titulo}
                      </span>
                      <p className="text-xs text-muted-foreground mt-1">{s.detalhe}</p>
                    </div>
                    <Button variant={s.tipo === "ok" ? "outline" : "default"} size="sm" onClick={() => setAlvo(e)}>
                      <Upload className="w-3.5 h-3.5" />
                      {cert ? "Substituir" : "Cadastrar"}
                    </Button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <InfoCard
          icon={Server}
          rotulo="Ambiente do eSocial"
          valor={environment === "production" ? "Produção" : "Produção restrita"}
          detalhe={environment === "production" ? "Os envios têm valor oficial" : "Ambiente de testes do governo"}
          destaque={environment === "production"}
        />
        <InfoCard icon={FileCode2} rotulo="Leiaute dos eventos" valor={versaoLeiaute} detalhe="Versão vigente do eSocial" />
        <InfoCard icon={KeyRound} rotulo="Versão do aplicativo" valor={verProc} detalhe="Informada nos eventos (verProc)" />
      </section>

      <CertificadoDialog
        empresa={alvo}
        onClose={() => setAlvo(null)}
        onSaved={async () => {
          setAlvo(null)
          await carregar()
        }}
      />
    </div>
  )
}

function InfoCard({
  icon: Icon,
  rotulo,
  valor,
  detalhe,
  destaque,
}: {
  icon: React.ElementType
  rotulo: string
  valor: string
  detalhe: string
  destaque?: boolean
}) {
  return (
    <div className="bg-card border border-border rounded-xl shadow-card p-5">
      <div className="flex items-center gap-2 text-muted-foreground">
        <Icon className="w-4 h-4" strokeWidth={1.75} />
        <p className="text-sm font-medium">{rotulo}</p>
      </div>
      <p className={cn("mt-3 text-lg font-semibold tracking-tight", destaque ? "text-destructive" : "text-foreground")}>{valor}</p>
      <p className="text-xs text-muted-foreground mt-0.5">{detalhe}</p>
    </div>
  )
}

function CertificadoDialog({ empresa, onClose, onSaved }: { empresa: Empresa | null; onClose: () => void; onSaved: () => void }) {
  const [arquivo, setArquivo] = useState<File | null>(null)
  const [senha, setSenha] = useState("")
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    setArquivo(null)
    setSenha("")
  }, [empresa])

  const salvar = async (ev: React.FormEvent) => {
    ev.preventDefault()
    if (!empresa || !arquivo || !senha) {
      toast.error("Escolha o arquivo do certificado e informe a senha.")
      return
    }
    setEnviando(true)
    try {
      const bytes = new Uint8Array(await arquivo.arrayBuffer())
      let binary = ""
      for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i])
      const res = await fetch("/api/certificates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyId: empresa.id, name: `${empresa.razao_social} - Certificado`, pfxBase64: btoa(binary), password: senha }),
      })
      const body = await res.json().catch(() => null)
      if (!res.ok) throw new Error(body?.error?.message || "Não foi possível cadastrar o certificado.")
      const doc: string | null = body?.info?.documento ?? null
      const cnpj = empresa.cnpj.replace(/[^0-9A-Za-z]/g, "").toUpperCase()
      if (doc && cnpj && doc !== cnpj) {
        toast.warning(`Certificado ativo, mas emitido para outro documento (${doc}). Para enviar por terceiros é preciso procuração eletrônica no eSocial.`)
      } else {
        toast.success(`Certificado ativo até ${fmt(body?.info?.validTo)}.`)
      }
      onSaved()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao cadastrar certificado.")
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Dialog open={!!empresa} onOpenChange={(o) => !o && !enviando && onClose()}>
      <DialogContent className={MODAL_RESPONSIVO}>
        <DialogHeader>
          <DialogTitle>Certificado digital</DialogTitle>
          <DialogDescription>{empresa?.razao_social}</DialogDescription>
        </DialogHeader>
        <form onSubmit={salvar} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="cert-arquivo">Arquivo do certificado A1 (.pfx ou .p12)</Label>
            <Input id="cert-arquivo" type="file" accept=".pfx,.p12" onChange={(e) => setArquivo(e.target.files?.[0] ?? null)} className="cursor-pointer" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="cert-senha">Senha do certificado</Label>
            <Input id="cert-senha" type="password" autoComplete="off" value={senha} onChange={(e) => setSenha(e.target.value)} placeholder="Senha definida na emissão" />
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            O arquivo e a senha são validados e guardados cifrados (AES-256). Depois de cadastrado, o certificado é usado
            automaticamente em todos os envios desta empresa até vencer.
          </p>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={enviando}>
              Cancelar
            </Button>
            <Button type="submit" disabled={enviando || !arquivo || !senha}>
              {enviando ? "Validando…" : "Ativar certificado"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
