"use client"

import type React from "react"
import { useCallback, useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { MODAL_RESPONSIVO } from "@/components/ui/modal"
import { ShieldCheck, ShieldAlert, ShieldX, Upload, KeyRound, Server, FileCode2, Building2, Handshake, Info, Landmark, Plus } from "lucide-react"
import { toast } from "sonner"
import { DashboardHeader } from "@/components/visual-components"
import { db } from "@/lib/data-client"
import { cn } from "@/lib/utils"
import { ROTULO_FORMA, certificadoServeParaForma, titularEhAEmpresa, type FormaTransmissao } from "@/lib/esocial/certificates/forma"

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
const ehProprio = (cert: Certificado, empresa: Empresa) => titularEhAEmpresa(cert.titular_documento, empresa.cnpj)
const vencido = (cert: Certificado) => !!cert.valid_to && new Date(cert.valid_to).getTime() <= Date.now()
const docTitular = (c: Certificado) =>
  c.titular_documento ? `${limpo(c.titular_documento).length === 11 ? "CPF" : "CNPJ"} ${fmtDoc(c.titular_documento)}` : "Titular não identificado"

async function arquivoEmBase64(arquivo: File) {
  const bytes = new Uint8Array(await arquivo.arrayBuffer())
  let binary = ""
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i])
  return btoa(binary)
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

/**
 * Certificado em uso: dentre os que servem para a forma de transmissão da empresa, o padrão
 * vigente ou, se ele venceu, outro vigente (mesma regra do servidor).
 */
function certificadoEmUso(vinculos: Vinculo[], forma: FormaTransmissao | null, empresa: Empresa): Certificado | null {
  const certs = vinculos
    .filter((v) => v.certificate && certificadoServeParaForma(forma, v.certificate.titular_documento, empresa.cnpj))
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
  const [formas, setFormas] = useState<Record<string, FormaTransmissao | null>>({})
  const [procuradorPara, setProcuradorPara] = useState<Empresa | null>(null)
  const [novoProcurador, setNovoProcurador] = useState<string[] | null>(null)
  const [mudandoForma, setMudandoForma] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    const { data: emps } = await db.from("empresas").select("id, razao_social, cnpj").order("razao_social")
    setEmpresas((emps || []) as Empresa[])
    const res = await fetch("/api/certificates")
    const body = await res.json().catch(() => null)
    const certs: Certificado[] = res.ok ? body?.certificados ?? [] : []
    setCertificados(certs)
    setFormas(res.ok ? body?.formas ?? {} : {})
    setVinculos(certs.flatMap((c) => c.empresas.map((e) => ({ company_id: e.id, is_default: e.is_default, certificate: c }))))
    setCarregando(false)
  }, [])

  const nomeEmpresa = (id: string) => empresas.find((e) => e.id === id)?.razao_social ?? "Empresa"

  /** Certificados de procurador: o titular não é nenhuma das empresas que o usam. */
  const procuradores = certificados.filter((c) => {
    const usadas = c.empresas.map((x) => empresas.find((e) => e.id === x.id)).filter((e): e is Empresa => !!e)
    return !c.titular_documento || !usadas.length || usadas.some((e) => !ehProprio(c, e))
  })

  /** Forma escolhida; sem escolha, a que corresponde ao certificado padrão (ou próprio). */
  const formaDe = (e: Empresa): { forma: FormaTransmissao; escolhida: boolean } => {
    const gravada = formas[e.id]
    if (gravada) return { forma: gravada, escolhida: true }
    const padrao = certificadoEmUso(vinculos.filter((v) => v.company_id === e.id), null, e)
    return { forma: padrao?.titular_documento && !ehProprio(padrao, e) ? "procuracao" : "proprio", escolhida: false }
  }

  const mudarForma = async (e: Empresa, forma: FormaTransmissao) => {
    setMudandoForma(e.id)
    try {
      const res = await fetch(`/api/empresas/${e.id}/forma-transmissao`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ forma }),
      })
      const body = await res.json().catch(() => null)
      if (!res.ok) throw new Error(body?.error?.message || "Não foi possível mudar a forma de transmissão.")
      await carregar()
      const temCert = certificados.some((c) => c.empresas.some((x) => x.id === e.id) && certificadoServeParaForma(forma, c.titular_documento, e.cnpj))
      if (!temCert) {
        if (forma === "procuracao") setProcuradorPara(e)
        else setAlvo(e)
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao mudar a forma de transmissão.")
    } finally {
      setMudandoForma(null)
    }
  }

  useEffect(() => {
    carregar()
  }, [carregar])

  const versaoLeiaute = `S-${leiaute.match(/(\d+)_(\d+)/)?.slice(1, 3).map(Number).join(".") ?? leiaute}`

  return (
    <div className="space-y-8">
      <DashboardHeader title="Certificados digitais" subtitle="Certificado de cada empresa, procuração eletrônica e ambiente de envio." />

      <section className="bg-card border border-border rounded-xl shadow-card">
        <div className="px-6 py-5 border-b border-border flex items-start gap-4">
          <div className="w-10 h-10 rounded-lg bg-brand-soft flex items-center justify-center shrink-0">
            <KeyRound className="w-5 h-5 text-brand-strong" strokeWidth={1.75} />
          </div>
          <div>
            <h2 className="text-base font-semibold text-foreground">Certificados digitais</h2>
            <p className="text-sm text-muted-foreground mt-0.5 max-w-3xl">
              Escolha como cada empresa envia ao eSocial: com o certificado A1 do próprio órgão ou por procuração eletrônica,
              com o certificado de um procurador. O certificado é cadastrado uma única vez e fica ativo até a data de validade,
              sem pedir a senha de novo. O sistema avisa 30 dias antes de vencer.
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
              const { forma, escolhida } = formaDe(e)
              const cert = certificadoEmUso(vinculos.filter((v) => v.company_id === e.id), forma, e)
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
                      {cert && forma === "procuracao" && (
                        <p className="text-xs text-brand-strong mt-0.5 flex items-center gap-1">
                          <Handshake className="w-3.5 h-3.5" /> Procurador: {cert.titular_nome ?? fmtDoc(cert.titular_documento)}
                          {cert.titular_documento ? ` · ${fmtDoc(cert.titular_documento)}` : ""}
                        </p>
                      )}
                      <div
                        role="radiogroup"
                        aria-label={`Forma de transmissão de ${e.razao_social}`}
                        className="mt-2 inline-flex rounded-lg border border-border p-0.5 bg-muted/40"
                      >
                        {(["proprio", "procuracao"] as const).map((f) => {
                          const Icone = f === "proprio" ? Landmark : Handshake
                          const ativo = forma === f
                          return (
                            <button
                              key={f}
                              type="button"
                              role="radio"
                              aria-checked={ativo}
                              disabled={mudandoForma === e.id}
                              onClick={() => (!ativo || !escolhida) && mudarForma(e, f)}
                              title={!escolhida && ativo ? "Detectado pelo certificado atual. Clique para confirmar." : ROTULO_FORMA[f]}
                              className={cn(
                                "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                                ativo ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                              )}
                            >
                              <Icone className="w-3.5 h-3.5" strokeWidth={1.75} />
                              <span className="whitespace-nowrap">{f === "proprio" ? "Certificado próprio" : "Procuração eletrônica"}</span>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 sm:justify-end">
                    <div className="text-left sm:text-right">
                      <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset", est.chip)}>
                        {s.titulo}
                      </span>
                      <p className="text-xs text-muted-foreground mt-1">{s.detalhe}</p>
                    </div>
                    {forma === "proprio" ? (
                      <Button variant={s.tipo === "ok" ? "outline" : "default"} size="sm" onClick={() => setAlvo(e)}>
                        <Upload className="w-3.5 h-3.5" />
                        {cert ? "Substituir" : "Cadastrar"}
                      </Button>
                    ) : (
                      <Button variant={s.tipo === "ok" ? "outline" : "default"} size="sm" onClick={() => setProcuradorPara(e)}>
                        <Handshake className="w-3.5 h-3.5" />
                        {cert ? "Trocar procurador" : "Escolher procurador"}
                      </Button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {!carregando && empresas.length > 0 && (
        <section className="bg-card border border-border rounded-xl shadow-card">
          <div className="px-6 py-5 border-b border-border flex items-start gap-4">
            <div className="w-10 h-10 rounded-lg bg-brand-soft flex items-center justify-center shrink-0">
              <Handshake className="w-5 h-5 text-brand-strong" strokeWidth={1.75} />
            </div>
            <div>
              <h2 className="text-base font-semibold text-foreground">Procuração eletrônica</h2>
              <p className="text-sm text-muted-foreground mt-0.5 max-w-3xl">
                Um certificado de procurador (e-CPF ou e-CNPJ) pode enviar os eventos de várias empresas. Cada empresa precisa
                dar procuração eletrônica ao procurador no e-CAC (serviço eSocial). Escolha aqui quais empresas cada certificado atende.
              </p>
            </div>
            <Button size="sm" variant="outline" className="ml-auto shrink-0" onClick={() => setNovoProcurador([])}>
              <Plus className="w-3.5 h-3.5" />
              Cadastrar procurador
            </Button>
          </div>
          {!procuradores.length && (
            <p className="px-6 py-6 text-sm text-muted-foreground">
              Nenhum certificado de procurador cadastrado. Os certificados das próprias empresas ficam no quadro acima.
            </p>
          )}
          <ul className="divide-y divide-border">
            {procuradores.map((c) => {
              const s = situacao(c)
              const est = ESTILO[s.tipo]
              return (
                <li key={c.id} className="px-6 py-4 flex flex-col sm:flex-row sm:items-center gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-foreground truncate">{c.titular_nome ?? c.name}</p>
                    <p className="text-xs text-muted-foreground tabular-nums">{docTitular(c)}</p>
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

      <VincularProcuradorDialog
        empresa={procuradorPara}
        certificados={certificados}
        onClose={() => setProcuradorPara(null)}
        onNovo={(e) => {
          setProcuradorPara(null)
          setNovoProcurador([e.id])
        }}
        onSaved={async () => {
          setProcuradorPara(null)
          await carregar()
        }}
      />

      <NovoProcuradorDialog
        iniciais={novoProcurador}
        empresas={empresas}
        onClose={() => setNovoProcurador(null)}
        onSaved={async () => {
          setNovoProcurador(null)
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
      const res = await fetch("/api/certificates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId: empresa.id,
          forma: "proprio",
          name: `${empresa.razao_social} - Certificado`,
          pfxBase64: await arquivoEmBase64(arquivo),
          password: senha,
        }),
      })
      const body = await res.json().catch(() => null)
      if (!res.ok) throw new Error(body?.error?.message || "Não foi possível cadastrar o certificado.")
      toast.success(`Certificado do órgão ativo até ${fmt(body?.info?.validTo)}.`)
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
          <DialogTitle>Certificado do próprio órgão</DialogTitle>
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
            Use o certificado A1 emitido para o CNPJ desta empresa (ou da matriz). O arquivo e a senha são validados e
            guardados cifrados (AES-256). Depois de cadastrado, o certificado é usado automaticamente em todos os envios
            desta empresa até vencer. Se quem envia é um procurador, escolha &quot;Procuração eletrônica&quot;.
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

/** Escolhe, dentre os certificados de procurador já cadastrados, o que envia pela empresa. */
function VincularProcuradorDialog({
  empresa,
  certificados,
  onClose,
  onNovo,
  onSaved,
}: {
  empresa: Empresa | null
  certificados: Certificado[]
  onClose: () => void
  onNovo: (empresa: Empresa) => void
  onSaved: () => void
}) {
  const [escolhido, setEscolhido] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)

  const opcoes = empresa ? certificados.filter((c) => c.titular_documento && !ehProprio(c, empresa) && !vencido(c)) : []
  const proprio = empresa ? certificados.find((c) => c.titular_documento && ehProprio(c, empresa) && !vencido(c)) : undefined

  const usarProprio = async () => {
    if (!empresa || !proprio) return
    setSalvando(true)
    try {
      const res = await fetch(`/api/empresas/${empresa.id}/forma-transmissao`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ forma: "proprio", certificadoId: proprio.id }),
      })
      const body = await res.json().catch(() => null)
      if (!res.ok) throw new Error(body?.error?.message || "Não foi possível usar o certificado próprio.")
      toast.success("A empresa passa a enviar com o próprio certificado, sem procuração.")
      onSaved()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao usar o certificado próprio.")
    } finally {
      setSalvando(false)
    }
  }

  useEffect(() => {
    if (!empresa) return
    const atual = opcoes.find((c) => c.empresas.some((e) => e.id === empresa.id && e.is_default))
    setEscolhido(atual?.id ?? opcoes[0]?.id ?? null)
  }, [empresa])

  const salvar = async () => {
    if (!empresa || !escolhido) return
    setSalvando(true)
    try {
      const res = await fetch(`/api/empresas/${empresa.id}/forma-transmissao`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ forma: "procuracao", certificadoId: escolhido }),
      })
      const body = await res.json().catch(() => null)
      if (!res.ok) throw new Error(body?.error?.message || "Não foi possível vincular o procurador.")
      toast.success("Procurador vinculado. Os próximos envios desta empresa usam este certificado.")
      onSaved()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao vincular o procurador.")
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Dialog open={!!empresa} onOpenChange={(o) => !o && !salvando && onClose()}>
      <DialogContent className={cn("sm:max-w-xl", MODAL_RESPONSIVO)}>
        <DialogHeader>
          <DialogTitle>Procurador que envia por esta empresa</DialogTitle>
          <DialogDescription>{empresa?.razao_social}</DialogDescription>
        </DialogHeader>
        <div className="rounded-lg bg-brand-soft/60 px-3 py-2.5 text-xs text-foreground flex gap-2">
          <Info className="w-4 h-4 shrink-0 text-brand-strong mt-0.5" />
          <span>
            O lote vai com a empresa como empregador e o procurador como transmissor. O eSocial só aceita se a empresa
            tiver cadastrado no e-CAC uma procuração eletrônica para o procurador, com acesso ao eSocial.
          </span>
        </div>
        {opcoes.length ? (
          <ul role="radiogroup" className="max-h-64 overflow-y-auto divide-y divide-border rounded-lg border border-border">
            {opcoes.map((c) => (
              <li key={c.id}>
                <label className="flex items-center gap-3 px-3 py-2.5 cursor-pointer hover:bg-muted/50">
                  <input
                    type="radio"
                    name="procurador"
                    checked={escolhido === c.id}
                    onChange={() => setEscolhido(c.id)}
                    className="h-4 w-4"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm text-foreground truncate">{c.titular_nome ?? c.name}</span>
                    <span className="block text-xs text-muted-foreground tabular-nums">
                      {docTitular(c)} · até {fmt(c.valid_to)}
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        ) : proprio ? (
          <div className="rounded-lg border border-border px-3 py-3 text-sm space-y-3">
            <p className="text-foreground">
              O certificado cadastrado para esta empresa é dela mesma ({proprio.titular_nome ?? proprio.name}, {docTitular(proprio)}),
              não de um procurador. Com ele, a empresa envia direto, sem procuração eletrônica.
            </p>
            <Button type="button" size="sm" onClick={usarProprio} disabled={salvando}>
              <Landmark className="w-3.5 h-3.5" />
              {salvando ? "Salvando…" : "Usar o certificado próprio"}
            </Button>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Nenhum certificado de procurador cadastrado. Cadastre o primeiro.</p>
        )}
        <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:justify-between">
          <Button type="button" variant="ghost" onClick={() => empresa && onNovo(empresa)} disabled={salvando}>
            <Plus className="w-3.5 h-3.5" />
            Cadastrar outro procurador
          </Button>
          <div className="flex gap-2 justify-end">
            <Button type="button" variant="outline" onClick={onClose} disabled={salvando}>
              Cancelar
            </Button>
            <Button type="button" onClick={salvar} disabled={salvando || !escolhido || !opcoes.length}>
              {salvando ? "Salvando…" : "Usar este procurador"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Cadastra o certificado de um procurador e o vincula às empresas que lhe deram procuração. */
function NovoProcuradorDialog({
  iniciais,
  empresas,
  onClose,
  onSaved,
}: {
  iniciais: string[] | null
  empresas: Empresa[]
  onClose: () => void
  onSaved: () => void
}) {
  const [arquivo, setArquivo] = useState<File | null>(null)
  const [senha, setSenha] = useState("")
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set())
  const [busca, setBusca] = useState("")
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    setArquivo(null)
    setSenha("")
    setBusca("")
    setMarcadas(new Set(iniciais ?? []))
  }, [iniciais])

  const termo = busca.trim().toLowerCase()
  const visiveis = empresas.filter((e) => !termo || e.razao_social.toLowerCase().includes(termo) || limpo(e.cnpj).includes(limpo(termo)))
  const alternar = (id: string) =>
    setMarcadas((atual) => {
      const novo = new Set(atual)
      if (novo.has(id)) novo.delete(id)
      else novo.add(id)
      return novo
    })

  const salvar = async (ev: React.FormEvent) => {
    ev.preventDefault()
    if (!arquivo || !senha) {
      toast.error("Escolha o arquivo do certificado e informe a senha.")
      return
    }
    if (!marcadas.size) {
      toast.error("Marque ao menos uma empresa que deu procuração.")
      return
    }
    setEnviando(true)
    try {
      const res = await fetch("/api/certificates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          empresaIds: [...marcadas],
          forma: "procuracao",
          name: `${arquivo.name.replace(/\.(pfx|p12)$/i, "")} - Procurador`,
          pfxBase64: await arquivoEmBase64(arquivo),
          password: senha,
        }),
      })
      const body = await res.json().catch(() => null)
      if (!res.ok) throw new Error(body?.error?.message || "Não foi possível cadastrar o certificado do procurador.")
      const quem = body?.info?.titularNome ?? fmtDoc(body?.info?.documento ?? null)
      toast.success(`Procurador ${quem} ativo até ${fmt(body?.info?.validTo)} em ${marcadas.size} empresa${marcadas.size === 1 ? "" : "s"}.`)
      onSaved()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao cadastrar o certificado do procurador.")
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Dialog open={!!iniciais} onOpenChange={(o) => !o && !enviando && onClose()}>
      <DialogContent className={cn("sm:max-w-xl", MODAL_RESPONSIVO)}>
        <DialogHeader>
          <DialogTitle>Certificado do procurador</DialogTitle>
          <DialogDescription>Procuração eletrônica: um certificado envia por várias empresas.</DialogDescription>
        </DialogHeader>
        <form onSubmit={salvar} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="proc-arquivo">Certificado A1 do procurador (.pfx ou .p12)</Label>
              <Input id="proc-arquivo" type="file" accept=".pfx,.p12" onChange={(e) => setArquivo(e.target.files?.[0] ?? null)} className="cursor-pointer" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="proc-senha">Senha do certificado</Label>
              <Input id="proc-senha" type="password" autoComplete="off" value={senha} onChange={(e) => setSenha(e.target.value)} placeholder="Senha definida na emissão" />
            </div>
          </div>
          <div className="space-y-2">
            <Label>Empresas que deram procuração a este titular</Label>
            <Input placeholder="Buscar por nome ou CNPJ" value={busca} onChange={(e) => setBusca(e.target.value)} />
            <ul className="max-h-56 overflow-y-auto divide-y divide-border rounded-lg border border-border">
              {visiveis.map((e) => (
                <li key={e.id}>
                  <label className="flex items-center gap-3 px-3 py-2 cursor-pointer hover:bg-muted/50">
                    <input type="checkbox" checked={marcadas.has(e.id)} onChange={() => alternar(e.id)} className="h-4 w-4" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm text-foreground truncate">{e.razao_social}</span>
                      <span className="block text-xs text-muted-foreground tabular-nums">CNPJ {e.cnpj}</span>
                    </span>
                  </label>
                </li>
              ))}
              {!visiveis.length && <li className="px-3 py-6 text-center text-sm text-muted-foreground">Nenhuma empresa encontrada.</li>}
            </ul>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            As empresas marcadas passam a enviar por procuração com este certificado. O arquivo e a senha são guardados
            cifrados (AES-256). Confira no e-CAC se cada empresa deu a procuração eletrônica com acesso ao eSocial.
          </p>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={enviando}>
              Cancelar
            </Button>
            <Button type="submit" disabled={enviando || !arquivo || !senha || !marcadas.size}>
              {enviando ? "Validando…" : `Ativar procurador (${marcadas.size})`}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
