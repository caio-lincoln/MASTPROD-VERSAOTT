"use client"

import type React from "react"
import { useCallback, useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { MODAL_RESPONSIVO } from "@/components/ui/modal"
import { ShieldCheck, ShieldAlert, ShieldX, Upload, KeyRound, Server, FileCode2, Building2, Handshake, Info } from "lucide-react"
import { toast } from "sonner"
import { DashboardHeader } from "@/components/visual-components"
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
  titular_documento: string | null
  titular_nome: string | null
  valid_from: string | null
  valid_to: string | null
  empresas: { id: string; is_default: boolean }[]
}

interface Vinculo {
  company_id: string
  is_default: boolean
  certificate: Certificado | null
}

const DIA = 24 * 60 * 60 * 1000
const fmt = (d: string | null) => (d ? new Date(d).toLocaleDateString("pt-BR") : "—")
const limpo = (doc: string | null | undefined) => (doc ?? "").replace(/[^0-9A-Za-z]/g, "").toUpperCase()
const fmtDoc = (doc: string | null) => {
  const d = limpo(doc)
  if (d.length === 14) return d.replace(/^(\w{2})(\w{3})(\w{3})(\w{4})(\d{2})$/, "$1.$2.$3/$4-$5")
  if (d.length === 11) return d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4")
  return doc ?? "—"
}
/** O titular é a própria empresa (mesmo CNPJ, ou mesma raiz no caso de filial)? */
const ehProprio = (cert: Certificado, empresa: Empresa) => {
  const t = limpo(cert.titular_documento)
  const c = limpo(empresa.cnpj)
  return !!t && (t === c || (t.length === 14 && c.length === 14 && t.slice(0, 8) === c.slice(0, 8)))
}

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
  const [certificados, setCertificados] = useState<Certificado[]>([])
  const [alvo, setAlvo] = useState<Empresa | null>(null)
  const [procuracao, setProcuracao] = useState<Certificado | null>(null)

  const carregar = useCallback(async () => {
    const { data: emps } = await db.from("empresas").select("id, razao_social, cnpj").order("razao_social")
    setEmpresas((emps || []) as Empresa[])
    const res = await fetch("/api/certificates")
    const body = await res.json().catch(() => null)
    const certs: Certificado[] = res.ok ? body?.certificados ?? [] : []
    setCertificados(certs)
    setVinculos(certs.flatMap((c) => c.empresas.map((e) => ({ company_id: e.id, is_default: e.is_default, certificate: c }))))
    setCarregando(false)
  }, [])

  const nomeEmpresa = (id: string) => empresas.find((e) => e.id === id)?.razao_social ?? "Empresa"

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
                      {cert && cert.titular_documento && !ehProprio(cert, e) && (
                        <p className="text-xs text-brand-strong mt-0.5 flex items-center gap-1">
                          <Handshake className="w-3.5 h-3.5" /> Por procuração: {cert.titular_nome ?? fmtDoc(cert.titular_documento)}
                        </p>
                      )}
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

      {!carregando && certificados.length > 0 && (
        <section className="bg-card border border-border rounded-xl shadow-card">
          <div className="px-6 py-5 border-b border-border flex items-start gap-4">
            <div className="w-10 h-10 rounded-lg bg-brand-soft flex items-center justify-center shrink-0">
              <Handshake className="w-5 h-5 text-brand-strong" strokeWidth={1.75} />
            </div>
            <div>
              <h2 className="text-base font-semibold text-foreground">Procuração eletrônica</h2>
              <p className="text-sm text-muted-foreground mt-0.5 max-w-3xl">
                Um certificado pode enviar os eventos de várias empresas. Para isso, cada empresa precisa dar procuração
                eletrônica ao titular do certificado no e-CAC (serviço eSocial). Escolha aqui quais empresas cada certificado atende.
              </p>
            </div>
          </div>
          <ul className="divide-y divide-border">
            {certificados.map((c) => {
              const s = situacao(c)
              const est = ESTILO[s.tipo]
              return (
                <li key={c.id} className="px-6 py-4 flex flex-col sm:flex-row sm:items-center gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-foreground truncate">{c.titular_nome ?? c.name}</p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {c.titular_documento ? `${limpo(c.titular_documento).length === 11 ? "CPF" : "CNPJ"} ${fmtDoc(c.titular_documento)}` : "Titular não identificado"}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1 truncate">
                      {c.empresas.length === 1 ? "Usado por " : `Usado por ${c.empresas.length} empresas: `}
                      {c.empresas.map((e) => nomeEmpresa(e.id)).join(", ")}
                    </p>
                  </div>
                  <div className="flex items-center gap-4 sm:justify-end">
                    <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset", est.chip)}>{s.titulo}</span>
                    <Button variant="outline" size="sm" onClick={() => setProcuracao(c)} disabled={s.tipo === "vencido"}>
                      Escolher empresas
                    </Button>
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      )}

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

      <ProcuracaoDialog
        certificado={procuracao}
        empresas={empresas}
        onClose={() => setProcuracao(null)}
        onSaved={async () => {
          setProcuracao(null)
          await carregar()
        }}
      />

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
        toast.warning(`Certificado ativo, emitido para outro documento (${fmtDoc(doc)}). O envio vale por procuração eletrônica: confira se a empresa deu a procuração no e-CAC.`)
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

function ProcuracaoDialog({
  certificado,
  empresas,
  onClose,
  onSaved,
}: {
  certificado: Certificado | null
  empresas: Empresa[]
  onClose: () => void
  onSaved: () => void
}) {
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set())
  const [busca, setBusca] = useState("")
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    setMarcadas(new Set(certificado?.empresas.map((e) => e.id) ?? []))
    setBusca("")
  }, [certificado])

  const termo = busca.trim().toLowerCase()
  const visiveis = empresas.filter((e) => !termo || e.razao_social.toLowerCase().includes(termo) || limpo(e.cnpj).includes(limpo(termo)))
  const alternar = (id: string) =>
    setMarcadas((atual) => {
      const novo = new Set(atual)
      if (novo.has(id)) novo.delete(id)
      else novo.add(id)
      return novo
    })

  const salvar = async () => {
    if (!certificado) return
    if (!marcadas.size) {
      toast.error("Marque ao menos uma empresa.")
      return
    }
    setSalvando(true)
    try {
      const res = await fetch(`/api/certificates/${certificado.id}/empresas`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ empresaIds: [...marcadas] }),
      })
      const body = await res.json().catch(() => null)
      if (!res.ok) throw new Error(body?.error?.message || "Não foi possível salvar.")
      toast.success("Empresas atualizadas. As novas passam a enviar com este certificado.")
      onSaved()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao salvar.")
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Dialog open={!!certificado} onOpenChange={(o) => !o && !salvando && onClose()}>
      <DialogContent className={cn("sm:max-w-xl", MODAL_RESPONSIVO)}>
        <DialogHeader>
          <DialogTitle>Empresas atendidas por este certificado</DialogTitle>
          <DialogDescription>
            {certificado?.titular_nome ?? certificado?.name}
            {certificado?.titular_documento ? ` · ${fmtDoc(certificado.titular_documento)}` : ""}
          </DialogDescription>
        </DialogHeader>
        <div className="rounded-lg bg-brand-soft/60 px-3 py-2.5 text-xs text-foreground flex gap-2">
          <Info className="w-4 h-4 shrink-0 text-brand-strong mt-0.5" />
          <span>
            Nas empresas marcadas como procuração, o eSocial só aceita o envio se a empresa tiver cadastrado no e-CAC uma
            procuração eletrônica para este titular com acesso ao eSocial. Sem ela, os eventos voltam recusados.
          </span>
        </div>
        <Input placeholder="Buscar por nome ou CNPJ" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <ul className="max-h-72 overflow-y-auto divide-y divide-border rounded-lg border border-border">
          {visiveis.map((e) => {
            const proprio = certificado ? ehProprio(certificado, e) : false
            return (
              <li key={e.id}>
                <label className="flex items-center gap-3 px-3 py-2.5 cursor-pointer hover:bg-muted/50">
                  <input type="checkbox" checked={marcadas.has(e.id)} onChange={() => alternar(e.id)} className="h-4 w-4" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm text-foreground truncate">{e.razao_social}</span>
                    <span className="block text-xs text-muted-foreground tabular-nums">CNPJ {e.cnpj}</span>
                  </span>
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium",
                      proprio ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"
                    )}
                  >
                    {proprio ? "Própria" : "Procuração"}
                  </span>
                </label>
              </li>
            )
          })}
          {!visiveis.length && <li className="px-3 py-6 text-center text-sm text-muted-foreground">Nenhuma empresa encontrada.</li>}
        </ul>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={salvando}>
            Cancelar
          </Button>
          <Button type="button" onClick={salvar} disabled={salvando}>
            {salvando ? "Salvando…" : `Salvar (${marcadas.size})`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
