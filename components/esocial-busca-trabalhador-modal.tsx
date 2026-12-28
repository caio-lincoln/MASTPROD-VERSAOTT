"use client"

import { useEffect, useState } from "react"
import { CloudDownload, CheckCircle2, XCircle } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Modal, DetailSection, ModalNotice } from "@/components/ui/modal"

/*
 * Busca no eSocial os eventos de um trabalhador num período (até 31 dias) e mostra a prévia
 * antes de gravar. O eSocial libera 10 acessos por dia por empregador; cada busca usa até 2.
 */

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  employee: { id: string; name: string; cpf: string; companyId: string } | null
  onImported: () => void
}

interface Cota {
  ambiente: "production" | "homologation"
  usadosHoje: number
  limite: number
  restantes: number
  bloqueadoCalendario: boolean
  emAndamento: boolean
}

interface Evento {
  id: string
  nrRec: string | null
  tipo: string | null
  baixado: boolean
  mensagem: string
}

interface Previa {
  totais: { trabalhadores: number; novos: number; atualizados: number; semAlteracao: number }
  sst: { tipo: string; novos: number; jaImportados: number }[]
  eventos: Record<string, number>
}

interface Resultado {
  buscaId: string
  periodo: { dtIni: string; dtFim: string }
  totalNoEsocial: number
  eventos: Evento[]
  previa: Previa | null
  avisos: string[]
  cota: Cota
}

const DIA = 24 * 60 * 60 * 1000
const paraInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
const fmtCpf = (cpf: string) => {
  const d = String(cpf || "").replace(/\D/g, "")
  return d.length === 11 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : cpf
}
const fmtData = (iso: string) => new Date(iso).toLocaleDateString("pt-BR")

export function EsocialBuscaTrabalhadorModal({ open, onOpenChange, employee, onImported }: Props) {
  const [cota, setCota] = useState<Cota | null>(null)
  const [inicio, setInicio] = useState("")
  const [fim, setFim] = useState("")
  const [buscando, setBuscando] = useState(false)
  const [importando, setImportando] = useState(false)
  const [resultado, setResultado] = useState<Resultado | null>(null)
  const [importado, setImportado] = useState(false)

  useEffect(() => {
    if (!open || !employee) return
    const hoje = new Date()
    setFim(paraInput(hoje))
    setInicio(paraInput(new Date(hoje.getTime() - 30 * DIA)))
    setResultado(null)
    setImportado(false)
    setCota(null)
    fetch(`/api/esocial/download?empresaId=${employee.companyId}`)
      .then(async (r) => {
        const body = await r.json().catch(() => null)
        if (!r.ok) throw new Error(body?.error?.message || "Não foi possível ver a cota do eSocial.")
        setCota(body)
      })
      .catch((err) => toast.error(err instanceof Error ? err.message : "Erro ao ver a cota do eSocial."))
  }, [open, employee])

  const dias = inicio && fim ? Math.round((new Date(fim).getTime() - new Date(inicio).getTime()) / DIA) : 0
  const periodoInvalido = !inicio || !fim || dias < 1 || dias > 31
  const bloqueado = !!cota && (cota.bloqueadoCalendario || cota.restantes < 1 || cota.emAndamento)

  const buscar = async () => {
    if (!employee) return
    setBuscando(true)
    setResultado(null)
    try {
      // Fim do dia escolhido; o servidor ainda traz para até 1 hora antes de agora
      const res = await fetch("/api/esocial/download/trabalhador", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          empresaId: employee.companyId,
          funcionarioId: employee.id,
          dtIni: new Date(`${inicio}T00:00:00`).toISOString(),
          dtFim: new Date(`${fim}T23:59:59`).toISOString(),
        }),
      })
      const body = await res.json().catch(() => null)
      if (!res.ok) throw new Error(body?.error?.message || "Não foi possível buscar no eSocial.")
      setResultado(body)
      setCota(body.cota)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao buscar no eSocial.")
      fetch(`/api/esocial/download?empresaId=${employee.companyId}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((c) => c && setCota(c))
        .catch(() => {})
    } finally {
      setBuscando(false)
    }
  }

  const importar = async () => {
    if (!employee || !resultado) return
    setImportando(true)
    try {
      const res = await fetch(`/api/esocial/download/${resultado.buscaId}/importar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ empresaId: employee.companyId }),
      })
      const body = await res.json().catch(() => null)
      if (!res.ok) throw new Error(body?.error?.message || "Não foi possível importar.")
      setImportado(true)
      toast.success("Eventos do eSocial importados.")
      onImported()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao importar.")
    } finally {
      setImportando(false)
    }
  }

  if (!employee) return null
  const baixados = resultado?.eventos.filter((e) => e.baixado).length ?? 0
  const sst = resultado?.previa?.sst.filter((s) => s.novos + s.jaImportados > 0) ?? []

  return (
    <Modal
      open={open}
      onOpenChange={(o) => !buscando && !importando && onOpenChange(o)}
      size="md"
      icon={CloudDownload}
      tone="brand"
      title="Buscar no eSocial"
      description={`${employee.name} · CPF ${fmtCpf(employee.cpf)}`}
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={buscando || importando}>
            Fechar
          </Button>
          {resultado?.previa && !importado ? (
            <Button onClick={importar} disabled={importando}>
              {importando ? "Importando…" : `Importar ${baixados} evento${baixados === 1 ? "" : "s"}`}
            </Button>
          ) : (
            !resultado && (
              <Button onClick={buscar} disabled={buscando || periodoInvalido || bloqueado || !cota}>
                {buscando ? "Buscando…" : "Buscar (usa até 2 acessos)"}
              </Button>
            )
          )}
        </>
      }
    >
      <div className="space-y-5">
        {cota?.ambiente === "production" && (
          <ModalNotice tone="info" title="Consulta no eSocial de produção">
            A busca só lê os eventos já enviados; nada é transmitido. Ela usa a cota diária do órgão no eSocial.
          </ModalNotice>
        )}
        {cota?.bloqueadoCalendario && (
          <ModalNotice tone="warning" title="Indisponível do dia 1 ao dia 7">
            O eSocial não aceita consultas nos 7 primeiros dias do mês. Tente a partir do dia 8.
          </ModalNotice>
        )}
        {cota && !cota.bloqueadoCalendario && cota.restantes < 1 && (
          <ModalNotice tone="warning" title="Cota de hoje esgotada">
            O eSocial permite {cota.limite} consultas por dia para este empregador. Tente amanhã.
          </ModalNotice>
        )}
        {cota?.emAndamento && (
          <ModalNotice tone="warning" title="Outra busca em andamento">
            Aguarde a busca anterior deste empregador terminar.
          </ModalNotice>
        )}

        {!resultado && (
          <DetailSection title="Período de recebimento no eSocial">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="busca-inicio">De</Label>
                <Input id="busca-inicio" type="date" value={inicio} max={fim} onChange={(e) => setInicio(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="busca-fim">Até</Label>
                <Input id="busca-fim" type="date" value={fim} min={inicio} onChange={(e) => setFim(e.target.value)} />
              </div>
            </div>
            <p className={periodoInvalido && inicio && fim ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
              {periodoInvalido && inicio && fim
                ? "Escolha um período de 1 a 31 dias."
                : "O eSocial busca pela data em que recebeu o evento, em períodos de até 31 dias. Até 50 eventos por busca."}
            </p>
            {cota && (
              <p className="text-xs text-muted-foreground">
                Acessos ao eSocial hoje: {cota.usadosHoje} de {cota.limite} (restam {cota.restantes}).
              </p>
            )}
          </DetailSection>
        )}

        {resultado && (
          <>
            <DetailSection title={`Encontrados de ${fmtData(resultado.periodo.dtIni)} a ${fmtData(resultado.periodo.dtFim)}`}>
              {!resultado.eventos.length ? (
                <p className="text-sm text-muted-foreground">Nenhum evento deste trabalhador recebido pelo eSocial no período.</p>
              ) : (
                <ul className="max-h-56 overflow-y-auto divide-y divide-border rounded-lg border border-border">
                  {resultado.eventos.map((e) => (
                    <li key={e.id} className="flex items-center gap-3 px-3 py-2">
                      {e.baixado ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0 text-success" />
                      ) : (
                        <XCircle className="w-4 h-4 shrink-0 text-muted-foreground" />
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-foreground">{e.tipo ?? "Evento"}</span>
                        <span className="block text-xs text-muted-foreground truncate tabular-nums">
                          {e.nrRec ? `Recibo ${e.nrRec}` : e.id}
                          {!e.baixado && e.mensagem ? ` · ${e.mensagem}` : ""}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </DetailSection>

            {resultado.previa && (
              <DetailSection title="O que muda no MASTPROD">
                <ul className="text-sm text-foreground space-y-1">
                  {resultado.previa.totais.novos + resultado.previa.totais.atualizados > 0 ? (
                    <li>
                      Cadastro do trabalhador: {resultado.previa.totais.novos ? "será criado" : "será atualizado"}.
                    </li>
                  ) : (
                    <li>Cadastro do trabalhador: sem alteração.</li>
                  )}
                  {sst.map((s) => (
                    <li key={s.tipo}>
                      {s.tipo}: {s.novos} novo{s.novos === 1 ? "" : "s"}
                      {s.jaImportados ? ` · ${s.jaImportados} já no histórico` : ""}
                    </li>
                  ))}
                </ul>
              </DetailSection>
            )}

            {importado && <ModalNotice tone="success" title="Importado">Os eventos já aparecem no histórico do trabalhador.</ModalNotice>}

            {resultado.avisos.map((a) => (
              <ModalNotice key={a} tone="warning">
                {a}
              </ModalNotice>
            ))}

            <p className="text-xs text-muted-foreground">
              Acessos ao eSocial hoje: {resultado.cota.usadosHoje} de {resultado.cota.limite}.
            </p>
          </>
        )}
      </div>
    </Modal>
  )
}
