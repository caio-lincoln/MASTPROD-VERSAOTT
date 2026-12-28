"use client"

import type React from "react"
import { useEffect, useId, useMemo, useRef, useState } from "react"
import { TABELAS, itemDaTabela, type ItemTabela, type NumeroTabela } from "@/lib/esocial/tabelas"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { AlertCircle, ChevronsUpDown } from "lucide-react"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { db } from "@/lib/data-client"

export const UFS = "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ")
export const SIM_NAO = [["S", "Sim"], ["N", "Não"]] as const

export function Field({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={`space-y-2 min-w-0 ${className ?? ""}`}>
      <Label className="text-sm">{label}</Label>
      {children}
    </div>
  )
}

export function Choice({
  value,
  onChange,
  options,
  placeholder = "Selecione",
}: {
  value: string
  onChange: (v: string) => void
  options: readonly (readonly [string, string])[]
  placeholder?: string
}) {
  return (
    // O Radix chama onValueChange("") quando o valor chega antes da opção existir; ignorar evita perder a seleção
    <Select value={value || undefined} onValueChange={(v) => v && onChange(v)}>
      <SelectTrigger className="w-full min-w-0 bg-card border-border text-foreground [&>span]:truncate">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent className="bg-popover border-border text-foreground max-h-72">
        {options.map(([v, l]) => (
          <SelectItem key={v} value={v}>
            {l}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export const Section = ({ title, description, children }: { title: string; description?: React.ReactNode; children: React.ReactNode }) => (
  <section className="space-y-4 p-5 rounded-xl bg-card border border-border">
    <div>
      <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      {description && <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{description}</p>}
    </div>
    {children}
  </section>
)

/** Texto de ajuda abaixo de um campo. */
export const Ajuda = ({ children }: { children: React.ReactNode }) => <p className="text-xs text-muted-foreground leading-relaxed">{children}</p>

export function TextInput(props: React.ComponentProps<typeof Input>) {
  return <Input {...props} className={`bg-card border-border ${props.className ?? ""}`} />
}

/**
 * Código de uma tabela oficial do eSocial com busca por código ou descrição.
 * Aceita mais de uma tabela (ex.: agente causador: Tabela 14 ou 15).
 */
export function TabelaInput({
  tabela,
  value,
  onChange,
  placeholder = "Digite o código ou parte da descrição",
}: {
  tabela: NumeroTabela | NumeroTabela[]
  value: string
  onChange: (codigo: string, item: ItemTabela | null) => void
  placeholder?: string
}) {
  const id = useId()
  const tabelas = Array.isArray(tabela) ? tabela : [tabela]
  const buscar = (codigo: string) => tabelas.map((t) => itemDaTabela(t, codigo)).find(Boolean) ?? null
  const rotulo = (i: ItemTabela) => `${i.codigo} - ${i.descricao}`
  const atual = buscar(value)
  const [texto, setTexto] = useState(atual ? rotulo(atual) : value)

  useEffect(() => {
    const item = buscar(value)
    if (item) setTexto(rotulo(item))
    else if (!value) setTexto("")
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, tabelas.join(",")])

  return (
    <div className="space-y-1 min-w-0">
      <TextInput
        list={id}
        value={texto}
        placeholder={placeholder}
        onChange={(e) => {
          const t = e.target.value
          setTexto(t)
          const codigo = t.split(" - ")[0].trim()
          onChange(codigo, buscar(codigo))
        }}
      />
      <datalist id={id}>
        {tabelas.flatMap((t) =>
          TABELAS[t].itens.map((i) => <option key={`${t}-${i.codigo}`} value={rotulo(i)} />)
        )}
      </datalist>
      {value && !atual && <p className="text-xs text-warning">Código não encontrado na {tabelas.map((t) => `Tabela ${t}`).join(" / ")}.</p>}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Rascunhos: o formulário é salvo automaticamente neste navegador enquanto é preenchido
// ---------------------------------------------------------------------------

const CHAVE_RASCUNHOS = "mp-rascunhos-v1"

export interface Rascunho<T> {
  id: string
  tipo: string
  resumo: string
  salvoEm: string
  dados: T
}

function lerRascunhos(): Rascunho<unknown>[] {
  try {
    const bruto = localStorage.getItem(CHAVE_RASCUNHOS)
    const lista = bruto ? JSON.parse(bruto) : []
    return Array.isArray(lista) ? lista : []
  } catch {
    return []
  }
}

function gravarRascunhos(lista: Rascunho<unknown>[]) {
  try {
    localStorage.setItem(CHAVE_RASCUNHOS, JSON.stringify(lista))
  } catch {}
}

/**
 * Guarda o preenchimento do formulário (por tipo de evento) a cada alteração.
 * `vazio` evita criar rascunho de formulário em branco; `concluir` apaga o rascunho
 * depois que o evento foi gerado.
 */
export function useRascunhos<T>(tipo: string, aberto: boolean, dados: T, opcoes: { vazio: boolean; resumo: string }) {
  const [idAtual, setIdAtual] = useState<string | null>(null)
  const [lista, setLista] = useState<Rascunho<T>[]>([])
  const [salvoEm, setSalvoEm] = useState<string | null>(null)

  const recarregar = () => setLista(lerRascunhos().filter((r) => r.tipo === tipo) as Rascunho<T>[])

  useEffect(() => {
    if (aberto) recarregar()
    else {
      setIdAtual(null)
      setSalvoEm(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto, tipo])

  // id do rascunho também num ref: salvarAgora() pode rodar antes do próximo render
  const idRef = useRef<string | null>(null)
  idRef.current = idAtual

  const salvarAgora = (): boolean => {
    if (opcoes.vazio) return false
    const id = idRef.current ?? `${tipo}-${Date.now().toString(36)}`
    idRef.current = id
    if (id !== idAtual) setIdAtual(id)
    const agora = new Date().toISOString()
    const outros = lerRascunhos().filter((r) => r.id !== id)
    gravarRascunhos([{ id, tipo, resumo: opcoes.resumo, salvoEm: agora, dados }, ...outros].slice(0, 30))
    setSalvoEm(agora)
    return true
  }

  const json = JSON.stringify(dados)
  useEffect(() => {
    if (!aberto || opcoes.vazio) return
    const timer = setTimeout(() => {
      salvarAgora()
      recarregar()
    }, 600)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [json, aberto, opcoes.vazio, opcoes.resumo])

  return {
    /** Rascunhos guardados deste tipo, exceto o que está aberto agora */
    outros: lista.filter((r) => r.id !== idAtual),
    salvoEm,
    /** Grava já (ao fechar ou em "Salvar rascunho"); false se o formulário está vazio */
    salvarAgora,
    abrir(r: Rascunho<T>) {
      idRef.current = r.id
      setIdAtual(r.id)
      setSalvoEm(r.salvoEm)
      return r.dados
    },
    descartar(id: string) {
      gravarRascunhos(lerRascunhos().filter((r) => r.id !== id))
      if (id === idAtual) {
        setIdAtual(null)
        setSalvoEm(null)
      }
      recarregar()
    },
    /** Evento gerado: o rascunho deixa de existir */
    concluir() {
      const id = idRef.current
      if (id) gravarRascunhos(lerRascunhos().filter((r) => r.id !== id))
      idRef.current = null
      setIdAtual(null)
      setSalvoEm(null)
    },
  }
}

const hora = (iso: string) => {
  const d = new Date(iso)
  const hoje = new Date().toDateString() === d.toDateString()
  return hoje ? `hoje às ${d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` : d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })
}

/** Lista de rascunhos guardados, mostrada no topo do formulário. */
export function RascunhosSalvos<T>({
  rascunhos,
  onContinuar,
  onDescartar,
}: {
  rascunhos: Rascunho<T>[]
  onContinuar: (r: Rascunho<T>) => void
  onDescartar: (id: string) => void
}) {
  if (!rascunhos.length) return null
  return (
    <div className="rounded-lg border border-brand/25 bg-brand-soft/60 p-4">
      <p className="text-sm font-medium text-foreground">
        {rascunhos.length === 1 ? "Você tem um rascunho salvo" : `Você tem ${rascunhos.length} rascunhos salvos`}
      </p>
      <ul className="mt-2 space-y-1.5">
        {rascunhos.map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-3 text-sm">
            <span className="min-w-0 truncate text-foreground">
              {r.resumo || "Sem trabalhador escolhido"} <span className="text-muted-foreground">· {hora(r.salvoEm)}</span>
            </span>
            <span className="flex gap-1 shrink-0">
              <Button type="button" size="sm" variant="outline" onClick={() => onContinuar(r)}>
                Continuar
              </Button>
              <Button type="button" size="sm" variant="ghost" className="text-muted-foreground hover:text-destructive" onClick={() => onDescartar(r.id)}>
                Descartar
              </Button>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Rodapé dos formulários de evento: estado do rascunho + ações. */
export function RodapeFormulario({
  salvoEm,
  saving,
  rotuloGerar,
  onFechar,
  onSalvarRascunho,
}: {
  salvoEm: string | null
  saving: boolean
  rotuloGerar: string
  onFechar: () => void
  onSalvarRascunho: () => void
}) {
  return (
    <div className="sticky bottom-0 z-10 -mx-6 -mb-6 px-6 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] bg-card/95 backdrop-blur border-t border-border flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
      <p className="text-xs text-muted-foreground">
        {salvoEm ? `Rascunho salvo automaticamente ${hora(salvoEm)}` : "O preenchimento é salvo automaticamente como rascunho."}
      </p>
      <div className="flex flex-col-reverse sm:flex-row gap-2 sm:justify-end [&>*]:w-full sm:[&>*]:w-auto">
        <Button type="button" variant="ghost" onClick={onFechar} disabled={saving}>
          Fechar
        </Button>
        <Button type="button" variant="outline" onClick={onSalvarRascunho} disabled={saving}>
          Salvar rascunho
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? "Gerando…" : rotuloGerar}
        </Button>
      </div>
    </div>
  )
}

export function ErrorList({ errors, title = "Corrija antes de gerar o evento" }: { errors: string[]; title?: string }) {
  if (!errors.length) return null
  return (
    <Alert className="bg-destructive/8 border-destructive/25">
      <AlertCircle className="h-4 w-4 text-destructive" />
      <AlertTitle className="text-destructive">{title}</AlertTitle>
      <AlertDescription className="text-destructive text-sm">
        <ul className="list-disc pl-4 space-y-1 mt-1">
          {errors.map((er, i) => (
            <li key={i} className="whitespace-pre-line">{er}</li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  )
}

export interface EmpresaOpt {
  id: string
  razao_social: string
  cnpj: string
}

export interface FuncionarioOpt {
  id: string
  nome: string
  cpf: string
  cargo: string | null
  matricula_esocial: string | null
  status: string
}

export interface EstadoTrabalhador {
  empresaId: string
  funcionarioId: string
  matricula: string
}

export interface VinculoOpt {
  matricula: string
  cargo: string | null
  data_admissao: string | null
}

/** Seleção de empresa, trabalhador e vínculo, comum aos eventos de SST. */
export function useTrabalhador(isOpen: boolean) {
  const [empresas, setEmpresas] = useState<EmpresaOpt[]>([])
  const [funcionarios, setFuncionarios] = useState<FuncionarioOpt[]>([])
  const [empresaId, setEmpresaIdState] = useState("")
  const [funcionarioId, setFuncionarioIdState] = useState("")
  const [matricula, setMatricula] = useState("")
  const [vinculos, setVinculos] = useState<VinculoOpt[]>([])

  useEffect(() => {
    if (!isOpen) return
    db.from("empresas")
      .select("id, razao_social, cnpj")
      .order("razao_social")
      .then(({ data }) => {
        const lista = (data || []) as EmpresaOpt[]
        setEmpresas(lista)
        // Com uma única empresa, ela já vem escolhida
        if (lista.length === 1) setEmpresaIdState((atual) => atual || lista[0].id)
      })
  }, [isOpen])

  useEffect(() => {
    if (!empresaId) {
      setFuncionarios([])
      return
    }
    db.from("funcionarios")
      .select("id, nome, cpf, cargo, matricula_esocial, status")
      .eq("empresa_id", empresaId)
      .order("nome")
      .then(({ data }) => setFuncionarios((data || []).filter((f: FuncionarioOpt) => f.status !== "cancelado")))
  }, [empresaId])

  // Vínculos ativos do trabalhador: com mais de um, a matrícula é escolhida numa lista
  useEffect(() => {
    setVinculos([])
    if (!funcionarioId) return
    db.from("funcionario_vinculos")
      .select("matricula, cargo, data_admissao")
      .eq("funcionario_id", funcionarioId)
      .eq("status", "ativo")
      .order("data_admissao", { ascending: false })
      .then(({ data }) => {
        const lista = ((data || []) as VinculoOpt[]).filter((v) => v.matricula)
        setVinculos(lista)
        setMatricula((m) => m || lista[0]?.matricula || "")
      })
  }, [funcionarioId])

  const setEmpresaId = (id: string) => {
    if (id === empresaId) return
    setEmpresaIdState(id)
    setFuncionarioIdState("")
    setMatricula("")
  }
  const setFuncionarioId = (id: string) => {
    setFuncionarioIdState(id)
    setMatricula(funcionarios.find((f) => f.id === id)?.matricula_esocial || "")
  }

  const empresa = empresas.find((e) => e.id === empresaId) ?? null
  const funcionario = funcionarios.find((f) => f.id === funcionarioId) ?? null
  const vinculo = vinculos.find((v) => v.matricula === matricula) ?? null
  const empresaOptions = useMemo(() => empresas.map((e) => [e.id, `${e.razao_social} (${e.cnpj})`] as const), [empresas])

  return {
    empresas,
    empresa,
    empresaId,
    setEmpresaId,
    funcionarios,
    funcionario,
    funcionarioId,
    setFuncionarioId,
    matricula,
    setMatricula,
    vinculos,
    vinculo,
    empresaOptions,
    estado: { empresaId, funcionarioId, matricula } as EstadoTrabalhador,
    /** Volta ao estado salvo num rascunho */
    restaurar(e: EstadoTrabalhador) {
      setEmpresaIdState(e.empresaId)
      setFuncionarioIdState(e.funcionarioId)
      setMatricula(e.matricula)
    },
    reset() {
      setEmpresaIdState(empresas.length === 1 ? empresas[0].id : "")
      setFuncionarioIdState("")
      setMatricula("")
    },
  }
}

const fmtCpf = (cpf: string) => {
  const d = String(cpf || "").replace(/\D/g, "")
  return d.length === 11 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : cpf
}

/** Escolha do trabalhador com busca por nome, CPF ou matrícula (centenas de nomes). */
export function FuncionarioPicker({ t }: { t: ReturnType<typeof useTrabalhador> }) {
  const [aberto, setAberto] = useState(false)
  const f = t.funcionario
  return (
    <Popover open={aberto} onOpenChange={setAberto}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={!t.empresaId}
          className="w-full h-10 px-3 rounded-lg border border-input bg-card shadow-card text-sm text-left flex items-center justify-between gap-2 disabled:bg-muted disabled:text-muted-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/25 focus-visible:border-ring"
        >
          <span className={cn("truncate", !f && "text-muted-foreground")}>
            {f ? f.nome : t.empresaId ? "Buscar por nome, CPF ou matrícula" : "Escolha a empresa primeiro"}
          </span>
          <ChevronsUpDown className="w-4 h-4 text-muted-foreground shrink-0" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="p-0 w-[var(--radix-popover-trigger-width)] min-w-[320px]">
        <Command
          filter={(valor, busca) => {
            const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
            const b = norm(busca)
            const digitos = busca.replace(/\D/g, "")
            return norm(valor).includes(b) || (digitos.length >= 3 && valor.replace(/\D/g, "").includes(digitos)) ? 1 : 0
          }}
        >
          <CommandInput placeholder="Nome, CPF ou matrícula" />
          <CommandList className="max-h-72">
            <CommandEmpty>Nenhum trabalhador encontrado.</CommandEmpty>
            {t.funcionarios.map((x) => (
              <CommandItem
                key={x.id}
                value={`${x.nome} ${x.cpf} ${x.matricula_esocial ?? ""} ${x.id}`}
                onSelect={() => {
                  t.setFuncionarioId(x.id)
                  setAberto(false)
                }}
                className="flex flex-col items-start gap-0"
              >
                <span className="text-sm text-foreground">{x.nome}</span>
                <span className="text-xs text-muted-foreground">
                  CPF {fmtCpf(x.cpf)}
                  {x.matricula_esocial ? ` · Matrícula ${x.matricula_esocial}` : ""}
                  {x.cargo ? ` · ${x.cargo}` : ""}
                  {x.status === "inativo" ? " · inativo" : ""}
                </span>
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}

export function TrabalhadorSection({ t }: { t: ReturnType<typeof useTrabalhador> }) {
  const dt = (d: string | null) => (d ? d.split("-").reverse().join("/") : "")
  return (
    <Section title="Trabalhador">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {t.empresas.length > 1 ? (
          <Field label="Empresa *">
            <Choice value={t.empresaId} onChange={t.setEmpresaId} options={t.empresaOptions} placeholder="Selecione a empresa" />
          </Field>
        ) : (
          <Field label="Empresa">
            <p className="h-10 px-3 flex items-center rounded-lg bg-muted text-sm text-foreground truncate">{t.empresa?.razao_social ?? "—"}</p>
          </Field>
        )}
        <Field label="Trabalhador *">
          <FuncionarioPicker t={t} />
        </Field>

        {t.funcionarioId && t.vinculos.length > 1 && (
          <Field label={`Vínculo * — ${t.vinculos.length} matrículas ativas; o evento é de uma delas`} className="md:col-span-2">
            <Choice
              value={t.matricula}
              onChange={t.setMatricula}
              options={t.vinculos.map(
                (v) => [v.matricula, `Matrícula ${v.matricula}${v.cargo ? ` · ${v.cargo}` : ""}${v.data_admissao ? ` · admitido em ${dt(v.data_admissao)}` : ""}`] as const
              )}
            />
          </Field>
        )}
        {t.funcionarioId && t.vinculos.length === 1 && (
          <div className="md:col-span-2 rounded-lg bg-muted px-4 py-3 text-sm flex flex-wrap gap-x-6 gap-y-1">
            <span>
              <span className="text-muted-foreground">Matrícula </span>
              <span className="font-medium text-foreground">{t.vinculos[0].matricula}</span>
            </span>
            {t.vinculos[0].cargo && (
              <span>
                <span className="text-muted-foreground">Cargo </span>
                <span className="text-foreground">{t.vinculos[0].cargo}</span>
              </span>
            )}
            {t.vinculos[0].data_admissao && (
              <span>
                <span className="text-muted-foreground">Admissão </span>
                <span className="text-foreground">{dt(t.vinculos[0].data_admissao)}</span>
              </span>
            )}
          </div>
        )}
        {t.funcionarioId && t.vinculos.length === 0 && (
          <Field label="Matrícula no eSocial *" className="md:col-span-2">
            <TextInput
              value={t.matricula}
              onChange={(e) => t.setMatricula(e.target.value)}
              placeholder="A mesma matrícula enviada no S-2200 pela folha/contabilidade"
              maxLength={30}
            />
          </Field>
        )}
      </div>
    </Section>
  )
}
