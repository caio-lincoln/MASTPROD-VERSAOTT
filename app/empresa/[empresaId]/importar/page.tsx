"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { AlertTriangle, Boxes, CheckCircle2, FileUp, Pencil, RotateCcw, Upload } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Textarea } from "@/components/ui/textarea"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ConfirmModal, Modal, ModalNotice } from "@/components/ui/modal"
import { DashboardHeader } from "@/components/visual-components"
import { Ajuda, Choice, Field, TextInput, UFS } from "@/components/esocial-form-parts"
import { agenteVazio, deForm, EditorAgentes, paraForm, type AgenteForm } from "@/components/ghe-agentes"
import { ambientesFaltando, chave, chaveRisco, descricaoRisco, lerPgr, mesmaEmpresa, pendenciasGhe, textoMedicoes, textoPlano, type DadosPgr, type GhePgr, type RiscoPgr } from "@/lib/importacao/pgr"
import { fmtCnpj } from "@/lib/navegacao"
import type { ContextoImportacao, ResultadoImportacao } from "@/lib/server/importacao-pgr"

/**
 * Importar PGR: abre o arquivo com os dados extraídos, compara com o cadastro, deixa corrigir
 * e só grava depois da confirmação. O arquivo é lido no navegador; nada sobe antes disso.
 */

const AUSENCIA = "09.01.001"
const TIPOS = ["Físico", "Químico", "Biológico", "Ergonômico", "Acidente"].map((v) => [v, v] as const)
const SEVERIDADES = ["Baixo", "Médio", "Alto", "Crítico"].map((v) => [v, v] as const)
const PROBABILIDADES = ["Baixa", "Média", "Alta"].map((v) => [v, v] as const)
const dataBR = (d: string | null) => (d ? d.split("-").reverse().join("/") : "—")

type ComIncluir = "responsaveis" | "ambientes" | "ghes" | "riscos" | "epis"

const JaExiste = () => <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">Já cadastrado<span className="max-sm:sr-only">, será mantido</span></span>

export default function ImportarPgrPage() {
  const { empresaId } = useParams<{ empresaId: string }>()
  const [ctx, setCtx] = useState<ContextoImportacao | null>(null)
  const [dados, setDados] = useState<DadosPgr | null>(null)
  const [erros, setErros] = useState<string[]>([])
  const [aba, setAba] = useState("conferir")
  const [editGhe, setEditGhe] = useState<number | null>(null)
  const [editRisco, setEditRisco] = useState<number | null>(null)
  const [confirmar, setConfirmar] = useState(false)
  const [resultado, setResultado] = useState<ResultadoImportacao | null>(null)
  const [arrastando, setArrastando] = useState(false)

  const carregar = useCallback(async () => {
    const res = await fetch(`/api/importacoes/pgr?empresaId=${empresaId}`)
    const body = await res.json()
    if (!res.ok) return toast.error(body?.error?.message || "Erro ao carregar o cadastro da empresa.")
    setCtx(body)
  }, [empresaId])

  useEffect(() => {
    carregar()
  }, [carregar])

  // A revisão só existe nesta página: avisa antes de fechar a aba do navegador
  const emRevisao = !!dados && !resultado
  useEffect(() => {
    if (!emRevisao) return
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener("beforeunload", avisar)
    return () => window.removeEventListener("beforeunload", avisar)
  }, [emRevisao])

  const abrirArquivo = async (arquivo: File | undefined) => {
    if (!arquivo) return
    setErros([])
    if (/\.pdf$/i.test(arquivo.name)) return setErros(["Esta tela ainda não lê PDF. Escolha o arquivo .json com os dados já extraídos do PGR."])
    let json: unknown
    try {
      json = JSON.parse(await arquivo.text())
    } catch {
      return setErros(["O arquivo não é um JSON válido."])
    }
    const r = lerPgr(json)
    if (!r.dados) return setErros(r.erros)
    setDados(r.dados)
    setAba("conferir")
  }

  const existentes = useMemo(() => {
    const s = (l: string[] | undefined) => new Set((l ?? []).map(chave))
    return { responsaveis: new Set(ctx?.responsaveis), ambientes: s(ctx?.ambientes), epis: s(ctx?.epis), ghes: s(ctx?.ghes.map((g) => g.nome)), riscos: new Set(ctx?.riscos) }
  }, [ctx])

  const existe = {
    responsaveis: (r: DadosPgr["responsaveis"][number]) => existentes.responsaveis.has(r.cpf),
    ambientes: (a: DadosPgr["ambientes"][number]) => existentes.ambientes.has(chave(a.nome)) || existentes.ambientes.has(chave(a.dsc_setor)),
    epis: (e: DadosPgr["epis"][number]) => existentes.epis.has(chave(e.nome)),
    ghes: (g: GhePgr) => existentes.ghes.has(chave(g.nome)),
    riscos: (r: RiscoPgr) => existentes.riscos.has(chaveRisco(r.nome_risco, r.setor, descricaoRisco(r))),
  }

  // Mesma ordem do servidor: o primeiro GHE completo fica com o cargo
  const pendencias = useMemo(() => {
    if (!dados || !ctx) return []
    const donos = new Map<string, string>()
    for (const g of ctx.ghes) if (g.ativo) for (const c of g.cargos) donos.set(chave(c), g.nome)
    const temResponsavel = dados.responsaveis.some((r) => r.incluir)
    return dados.ghes.map((g) => {
      if (!g.incluir || existentes.ghes.has(chave(g.nome))) return []
      const p = pendenciasGhe(g, (c) => donos.get(chave(c)), temResponsavel)
      if (!p.length) for (const c of g.cargos) donos.set(chave(c), g.nome)
      return p
    })
  }, [dados, ctx, existentes])

  if (resultado) return <Resultado r={resultado} empresaId={empresaId} />

  if (!dados || !ctx) {
    return (
      <div className="space-y-6">
        <DashboardHeader title="Importar PGR" subtitle="Leva ambientes, GHEs, riscos e EPIs do documento para o cadastro" />
        <label
          onDragOver={(e) => {
            e.preventDefault()
            setArrastando(true)
          }}
          onDragLeave={() => setArrastando(false)}
          onDrop={(e) => {
            e.preventDefault()
            setArrastando(false)
            abrirArquivo(e.dataTransfer.files[0])
          }}
          className={`block cursor-pointer rounded-xl border border-dashed p-10 text-center focus-within:ring-[3px] focus-within:ring-ring/25 ${arrastando ? "border-primary bg-primary/5" : "border-border bg-card hover:bg-muted/40"}`}
        >
          <Upload className="w-10 h-10 mx-auto text-muted-foreground mb-3" strokeWidth={1.5} />
          <span className="block font-medium">Escolha o arquivo do PGR ou arraste para cá</span>
          <span className="block text-sm text-muted-foreground mt-1">Arquivo .json com os dados extraídos. Você confere tudo antes de gravar.</span>
          <input
            type="file"
            accept=".json,application/json"
            className="sr-only"
            disabled={!ctx}
            onChange={(e) => {
              abrirArquivo(e.target.files?.[0])
              e.target.value = ""
            }}
          />
        </label>
        {erros.length > 0 && (
          <div role="alert">
            <ModalNotice tone="danger" title="Não foi possível abrir o arquivo">
              <ul className="list-disc pl-4 space-y-1">{erros.map((e) => <li key={e}>{e}</li>)}</ul>
            </ModalNotice>
          </div>
        )}
      </div>
    )
  }

  const empresaCerta = !!ctx.empresa && mesmaEmpresa(ctx.empresa.cnpj, dados.empresa.cnpj)
  const semAmbiente = ambientesFaltando(dados, ctx.ambientes)
  const novos = <K extends ComIncluir>(k: K) => (dados[k] as { incluir: boolean }[]).filter((x) => x.incluir && !(existe[k] as (v: unknown) => boolean)(x)).length
  const qtd = { responsaveis: novos("responsaveis"), ambientes: novos("ambientes"), ghes: novos("ghes"), riscos: novos("riscos"), epis: novos("epis") }
  const inativos = pendencias.filter((p) => p.length).length
  const criaRascunho = dados.criar_rascunho && !ctx.temRascunho
  const totalNovos = Object.values(qtd).reduce((a, b) => a + b, 0)
  const bloqueio = !empresaCerta
    ? "O CNPJ do PGR é diferente do CNPJ desta empresa."
    : semAmbiente.length
      ? `Há GHE em ambiente desmarcado: ${semAmbiente.join(", ")}.`
      : !totalNovos && !criaRascunho
        ? "Não há nada novo para gravar."
        : null

  const mudar = <K extends ComIncluir>(k: K, i: number, p: Partial<DadosPgr[K][number]>) =>
    setDados({ ...dados, [k]: dados[k].map((x, idx) => (idx === i ? { ...x, ...p } : x)) })

  // Renomear o ambiente acompanha os GHEs e riscos que apontam para ele
  const renomearAmbiente = (i: number, nome: string) => {
    const antes = dados.ambientes[i].nome
    setDados({
      ...dados,
      ambientes: dados.ambientes.map((a, idx) => (idx === i ? { ...a, nome, dsc_setor: a.dsc_setor === antes ? nome.slice(0, 100) : a.dsc_setor } : a)),
      ghes: dados.ghes.map((g) => (g.ambiente === antes ? { ...g, ambiente: nome } : g)),
      riscos: dados.riscos.map((r) => (r.setor === antes ? { ...r, setor: nome } : r)),
    })
  }

  const gravar = async () => {
    const res = await fetch("/api/importacoes/pgr", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ empresaId, dados }) })
    const body = await res.json().catch(() => null)
    setConfirmar(false)
    if (!res.ok || !body) {
      setErros([body?.error?.message || "Erro ao gravar. Nada foi gravado."])
      setAba("conferir")
      return
    }
    setErros([])
    setResultado(body)
  }

  const cargosRisco = [...new Set(dados.riscos.map((r) => r.cargo ?? "Sem cargo"))]
  const caixa = (k: ComIncluir, i: number, nome: string) => (
    <Checkbox checked={dados[k][i].incluir} aria-label={`Importar ${nome}`} onCheckedChange={(v) => mudar(k, i, { incluir: v === true } as never)} />
  )

  return (
    <div className="space-y-6">
      <DashboardHeader title="Importar PGR" subtitle={`${dados.empresa.razao_social} · ${dados.fonte ?? "arquivo"} · vigência ${dataBR(dados.documento.data_emissao)} a ${dataBR(dados.documento.validade)}`}>
        <Button variant="outline" onClick={() => setDados(null)}><RotateCcw className="w-4 h-4 mr-1" /> Trocar arquivo</Button>
      </DashboardHeader>

      {!empresaCerta && (
        <ModalNotice tone="danger" title="Este PGR é de outra empresa">
          O documento é de {dados.empresa.razao_social} ({fmtCnpj(dados.empresa.cnpj)}) e você está em {ctx.empresa?.razao_social} ({fmtCnpj(ctx.empresa?.cnpj ?? "")}).
          Troque de empresa no topo da página ou <Link href="/dashboard/companies" className="underline">cadastre a empresa</Link>.
        </ModalNotice>
      )}
      {erros.length > 0 && <div role="alert"><ModalNotice tone="danger" title="Nada foi gravado"><span className="whitespace-pre-line">{erros.join("\n")}</span></ModalNotice></div>}

      <Tabs value={aba} onValueChange={setAba}>
        <TabsList className="h-auto flex-wrap justify-start">
          <TabsTrigger value="conferir">Conferir ({dados.pendencias.length})</TabsTrigger>
          <TabsTrigger value="ambientes">Ambientes ({dados.ambientes.length})</TabsTrigger>
          <TabsTrigger value="ghes">GHEs ({dados.ghes.length})</TabsTrigger>
          <TabsTrigger value="riscos">Riscos ({dados.riscos.length})</TabsTrigger>
          <TabsTrigger value="epis">EPIs ({dados.epis.length})</TabsTrigger>
          <TabsTrigger value="documento">Documento</TabsTrigger>
        </TabsList>

        <TabsContent value="conferir" className="mt-4">
          <ul className="divide-y divide-border rounded-xl border border-border bg-card">
            {dados.pendencias.map((p) => (
              <li key={p.item} className="flex gap-3 p-4">
                <AlertTriangle className={`mt-0.5 w-4 h-4 shrink-0 ${p.prioridade === "Alta" ? "text-destructive" : p.prioridade === "Média" ? "text-warning" : "text-muted-foreground"}`} />
                <div className="min-w-0 text-sm">
                  <p className="font-medium">{p.item} <span className="font-normal text-muted-foreground">· prioridade {p.prioridade?.toLowerCase() ?? "não informada"}{p.paginas ? ` · pág. ${p.paginas}` : ""}</span></p>
                  {p.detalhe && <p className="mt-0.5 text-muted-foreground">{p.detalhe}</p>}
                </div>
              </li>
            ))}
            {!dados.pendencias.length && <li className="p-4 text-sm text-muted-foreground">Nenhuma observação no arquivo.</li>}
          </ul>
        </TabsContent>

        <TabsContent value="ambientes" className="mt-4 space-y-6">
          <section className="space-y-3">
            <h2 className="text-sm font-semibold">Ambientes de trabalho</h2>
            {dados.ambientes.map((a, i) => (
              <div key={i} className="flex items-start gap-3 rounded-lg border border-border bg-card p-4">
                <div className="pt-1">{caixa("ambientes", i, a.nome)}</div>
                <div className="grid flex-1 min-w-0 grid-cols-1 md:grid-cols-3 gap-3">
                  <Field label="Nome interno"><TextInput value={a.nome} maxLength={200} onChange={(e) => renomearAmbiente(i, e.target.value)} /></Field>
                  <Field label="Setor no eSocial"><TextInput value={a.dsc_setor} maxLength={100} onChange={(e) => mudar("ambientes", i, { dsc_setor: e.target.value })} /></Field>
                  <Field label="Inscrição do local"><TextInput value={a.nr_insc} onChange={(e) => mudar("ambientes", i, { nr_insc: e.target.value })} /></Field>
                  {existe.ambientes(a) && <div><JaExiste /></div>}
                </div>
              </div>
            ))}
          </section>
          <section className="space-y-3">
            <h2 className="text-sm font-semibold">Responsável técnico</h2>
            {dados.responsaveis.map((r, i) => (
              <div key={i} className="flex items-start gap-3 rounded-lg border border-border bg-card p-4">
                <div className="pt-1">{caixa("responsaveis", i, r.nome)}</div>
                <div className="grid flex-1 min-w-0 grid-cols-1 md:grid-cols-4 gap-3">
                  <Field label="Nome"><TextInput value={r.nome} onChange={(e) => mudar("responsaveis", i, { nome: e.target.value })} /></Field>
                  <Field label="CPF"><TextInput value={r.cpf} maxLength={14} onChange={(e) => mudar("responsaveis", i, { cpf: e.target.value.replace(/\D/g, "") })} /></Field>
                  <Field label="Nº no conselho"><TextInput value={r.nr_oc ?? ""} maxLength={14} onChange={(e) => mudar("responsaveis", i, { nr_oc: e.target.value })} /></Field>
                  <Field label="UF"><Choice value={r.uf_oc ?? ""} onChange={(v) => mudar("responsaveis", i, { uf_oc: v })} options={UFS.map((u) => [u, u] as const)} /></Field>
                  {existe.responsaveis(r) && <div><JaExiste /></div>}
                </div>
              </div>
            ))}
            {!dados.responsaveis.length && <p className="text-sm text-muted-foreground">O arquivo não traz responsável técnico.</p>}
          </section>
        </TabsContent>

        <TabsContent value="ghes" className="mt-4 space-y-3">
          <p className="text-sm text-muted-foreground max-w-3xl">
            GHE completo entra ativo. Com pendência, entra <strong>inativo</strong>: não é usado no S-2240 até você completar, aqui ou depois na tela de GHE.
          </p>
          {dados.ghes.map((g, i) => {
            const ja = existe.ghes(g)
            const ausente = g.agentes.length === 1 && g.agentes[0].codAgNoc === AUSENCIA
            return (
              <section key={i} className="flex items-start gap-3 rounded-xl border border-border bg-card p-4">
                <div className="pt-1">{caixa("ghes", i, g.nome)}</div>
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold">{g.nome}</h3>
                    {ja ? <JaExiste /> : g.incluir && (
                      pendencias[i]?.length
                        ? <span className="rounded-full bg-warning/10 px-2 py-0.5 text-xs text-warning">Entra inativo</span>
                        : <span className="rounded-full bg-success/10 px-2 py-0.5 text-xs text-success">Pronto</span>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground">{g.ambiente} · {ausente ? "Sem agente nocivo" : `Agentes: ${g.agentes.map((a) => a.codAgNoc || "sem código").join(", ")}`}</p>
                  {pendencias[i]?.length > 0 && <ul className="list-disc pl-4 text-sm text-warning space-y-0.5">{pendencias[i].map((p) => <li key={p}>{p}</li>)}</ul>}
                  {g.ausencia_deduzida && !ja && (
                    <Button size="sm" variant="outline" onClick={() => mudar("ghes", i, { ausencia_deduzida: false })}>
                      <CheckCircle2 className="w-4 h-4 mr-1" /> Confirmar sem agente nocivo
                    </Button>
                  )}
                </div>
                {!ja && <Button size="icon-sm" variant="ghost" aria-label={`Editar ${g.nome}`} onClick={() => setEditGhe(i)}><Pencil className="w-4 h-4" /></Button>}
              </section>
            )
          })}
        </TabsContent>

        <TabsContent value="riscos" className="mt-4 space-y-4">
          {cargosRisco.map((c) => (
            <section key={c} className="rounded-xl border border-border bg-card overflow-hidden">
              <h3 className="bg-muted px-4 py-2 text-sm font-semibold">{c}</h3>
              <ul className="divide-y divide-border">
                {dados.riscos.map((r, i) => (r.cargo ?? "Sem cargo") === c && (
                  <li key={i} className="flex items-center gap-3 px-4 py-2.5">
                    {caixa("riscos", i, `${r.nome_risco}, ${c}`)}
                    <div className="min-w-0 flex-1 text-sm">
                      <p>{r.nome_risco}</p>
                      <p className="text-xs text-muted-foreground">{[r.tipo, r.probabilidade && `probabilidade ${r.probabilidade.toLowerCase()}`, r.severidade && `severidade ${r.severidade.toLowerCase()}`, r.cod_agente_nocivo && `eSocial ${r.cod_agente_nocivo}`].filter(Boolean).join(" · ")}</p>
                    </div>
                    {existe.riscos(r) ? <JaExiste /> : <Button size="icon-sm" variant="ghost" aria-label={`Editar ${r.nome_risco}, ${c}`} onClick={() => setEditRisco(i)}><Pencil className="w-4 h-4" /></Button>}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </TabsContent>

        <TabsContent value="epis" className="mt-4 space-y-2">
          {dados.epis.map((e, i) => (
            <div key={i} className="flex flex-wrap sm:flex-nowrap items-center gap-3 rounded-lg border border-border bg-card p-3">
              {caixa("epis", i, e.nome)}
              <TextInput aria-label="Nome do EPI" value={e.nome} className="flex-1 min-w-0 max-sm:min-w-[75%]" onChange={(x) => mudar("epis", i, { nome: x.target.value })} />
              <TextInput aria-label={`CA de ${e.nome}`} value={e.certificado_aprovacao ?? ""} placeholder="CA" className="w-28 shrink-0 max-sm:ml-7" onChange={(x) => mudar("epis", i, { certificado_aprovacao: x.target.value })} />
              {existe.epis(e) && <JaExiste />}
            </div>
          ))}
        </TabsContent>

        <TabsContent value="documento" className="mt-4 space-y-4">
          <label className="flex items-start gap-3 rounded-lg border border-border bg-card p-4 text-sm cursor-pointer">
            <Checkbox checked={criaRascunho} disabled={ctx.temRascunho} onCheckedChange={(v) => setDados({ ...dados, criar_rascunho: v === true })} />
            <span>
              <span className="font-medium">Criar rascunho do PGR</span>
              <span className="block text-muted-foreground">
                {ctx.temRascunho ? "A empresa já tem um rascunho de PGR, que não será alterado." : "Leva o plano de ação e as medições abaixo para um novo rascunho, em Documentos."}
              </span>
            </span>
          </label>
          {[["Plano de ação", textoPlano(dados)], ["Avaliações quantitativas", textoMedicoes(dados)]].map(([t, x]) => (
            <section key={t} className="rounded-xl border border-border bg-card p-4">
              <h3 className="text-sm font-semibold">{t}</h3>
              <p className="mt-2 whitespace-pre-line text-sm text-muted-foreground">{x || "Não consta no arquivo."}</p>
            </section>
          ))}
        </TabsContent>
      </Tabs>

      <div className="sticky bottom-0 z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-t-xl border border-border bg-card p-4">
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {bloqueio ?? `Para gravar: ${qtd.ambientes} ambiente(s), ${qtd.ghes} GHE(s), ${qtd.riscos} risco(s) e ${qtd.epis} EPI(s).`}
        </p>
        <Button disabled={!!bloqueio} onClick={() => setConfirmar(true)}><FileUp className="w-4 h-4 mr-1" /> Gravar no cadastro</Button>
      </div>

      <ConfirmModal
        open={confirmar}
        onOpenChange={setConfirmar}
        tone="default"
        icon={FileUp}
        title="Gravar no cadastro?"
        description="Nada é enviado ao eSocial. O que já está cadastrado não muda."
        alvo={
          <ul className="space-y-1 font-normal">
            <li>{ctx.empresa?.razao_social}</li>
            <li>{qtd.responsaveis} responsável(is) e {qtd.ambientes} ambiente(s)</li>
            <li>{qtd.ghes} GHE(s){inativos ? `, ${inativos} deles inativo(s) por pendência` : ""}</li>
            <li>{qtd.riscos} risco(s) e {qtd.epis} EPI(s)</li>
            {criaRascunho && <li>1 rascunho de PGR</li>}
          </ul>
        }
        confirmLabel="Gravar"
        onConfirm={gravar}
      />

      {editGhe !== null && (
        <ModalGhe
          ghe={dados.ghes[editGhe]}
          cargos={ctx.cargos}
          ambientes={[...new Set([...dados.ambientes.map((a) => a.nome), dados.ghes[editGhe].ambiente])]}
          onFechar={() => setEditGhe(null)}
          onSalvar={(g) => {
            mudar("ghes", editGhe, g)
            setEditGhe(null)
          }}
        />
      )}
      {editRisco !== null && (
        <ModalRisco
          risco={dados.riscos[editRisco]}
          onFechar={() => setEditRisco(null)}
          onSalvar={(r) => {
            mudar("riscos", editRisco, r)
            setEditRisco(null)
          }}
        />
      )}
    </div>
  )
}

function ModalGhe({ ghe, cargos, ambientes, onFechar, onSalvar }: { ghe: GhePgr; cargos: ContextoImportacao["cargos"]; ambientes: string[]; onFechar: () => void; onSalvar: (g: GhePgr) => void }) {
  const [g, setG] = useState(ghe)
  const [agentes, setAgentes] = useState<AgenteForm[]>(ghe.agentes.length ? ghe.agentes.map(paraForm) : [agenteVazio()])
  const [erro, setErro] = useState<string | null>(null)
  const doCadastro = new Set(cargos.map((c) => chave(c.cargo)))
  const soNoPgr = g.cargos.filter((c) => !doCadastro.has(chave(c)))

  const salvar = () => {
    if (!g.nome.trim() || !g.dscAtivDes.trim()) return setErro("Informe o nome e as atividades.")
    if (agentes.some((a) => !/^\d{2}\.\d{2}\.\d{3}$/.test(a.codAgNoc))) return setErro("Escolha o código de cada agente na Tabela 24.")
    const lidos = agentes.map(deForm)
    if (lidos.some((a) => Number.isNaN(a.intConc) || Number.isNaN(a.limTol))) return setErro("Valor medido e limite precisam ser números.")
    // Trocar o agente resolve a dedução; manter 09.01.001 continua pedindo a confirmação
    const deduzida = g.ausencia_deduzida && lidos.length === 1 && lidos[0].codAgNoc === AUSENCIA
    onSalvar({ ...g, ausencia_deduzida: deduzida, agentes: lidos as GhePgr["agentes"] })
  }

  return (
    <Modal
      open
      onOpenChange={(o) => !o && onFechar()}
      size="xl"
      icon={Boxes}
      tone="brand"
      title={`Revisar ${ghe.nome}`}
      description="As mudanças ficam só na revisão até você gravar."
      footer={<><Button variant="outline" onClick={onFechar}>Cancelar</Button><Button onClick={salvar}>Aplicar</Button></>}
    >
      <div className="space-y-6">
        {erro && <ModalNotice tone="danger">{erro}</ModalNotice>}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="Nome do GHE *"><TextInput value={g.nome} maxLength={80} onChange={(e) => setG({ ...g, nome: e.target.value })} /></Field>
          <Field label="Ambiente *"><Choice value={g.ambiente} onChange={(v) => setG({ ...g, ambiente: v })} options={ambientes.map((a) => [a, a] as const)} /></Field>
          <Field label="Atividades desempenhadas *" className="md:col-span-2">
            <Textarea value={g.dscAtivDes} maxLength={999} className="min-h-[72px]" onChange={(e) => setG({ ...g, dscAtivDes: e.target.value })} />
          </Field>
        </div>
        <section className="space-y-2">
          <p className="text-sm font-medium">Cargos do cadastro neste GHE</p>
          {cargos.length ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 max-h-48 overflow-y-auto rounded-lg border border-border p-2">
              {cargos.map((c) => (
                <label key={c.cargo} className="flex items-center gap-2 rounded px-2 py-1.5 text-sm cursor-pointer hover:bg-muted/60">
                  <Checkbox
                    checked={g.cargos.some((x) => chave(x) === chave(c.cargo))}
                    onCheckedChange={(v) => setG({ ...g, cargos: v ? [...g.cargos, c.cargo] : g.cargos.filter((x) => chave(x) !== chave(c.cargo)) })}
                  />
                  <span className="flex-1 min-w-0 truncate">{c.cargo}</span>
                  <span className="text-xs text-muted-foreground">{c.total}</span>
                </label>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Nenhum trabalhador ativo com cargo informado.</p>
          )}
          {soNoPgr.length > 0 && <Ajuda>No PGR, sem trabalhador com este cargo no cadastro: {soNoPgr.join(", ")}.</Ajuda>}
        </section>
        <EditorAgentes agentes={agentes} onChange={setAgentes} />
      </div>
    </Modal>
  )
}

function ModalRisco({ risco, onFechar, onSalvar }: { risco: RiscoPgr; onFechar: () => void; onSalvar: (r: RiscoPgr) => void }) {
  const [r, setR] = useState(risco)
  const longo = (k: "fonte_geradora" | "medidas_controle" | "consequencias" | "observacoes", label: string) => (
    <Field label={label} className="md:col-span-3"><Textarea value={r[k] ?? ""} onChange={(e) => setR({ ...r, [k]: e.target.value })} /></Field>
  )
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onFechar()}
      size="lg"
      icon={AlertTriangle}
      title={risco.nome_risco}
      description={[risco.cargo, risco.probabilidade_pgr && `no PGR: probabilidade ${risco.probabilidade_pgr}`, risco.severidade_pgr && `severidade ${risco.severidade_pgr}`].filter(Boolean).join(" · ")}
      footer={<><Button variant="outline" onClick={onFechar}>Cancelar</Button><Button disabled={!r.nome_risco.trim()} onClick={() => onSalvar(r)}>Aplicar</Button></>}
    >
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Field label="Risco *" className="md:col-span-2"><TextInput value={r.nome_risco} onChange={(e) => setR({ ...r, nome_risco: e.target.value })} /></Field>
        <Field label="Setor"><TextInput value={r.setor ?? ""} onChange={(e) => setR({ ...r, setor: e.target.value })} /></Field>
        <Field label="Tipo"><Choice value={r.tipo ?? ""} onChange={(v) => setR({ ...r, tipo: v })} options={TIPOS} /></Field>
        <Field label="Probabilidade"><Choice value={r.probabilidade ?? ""} onChange={(v) => setR({ ...r, probabilidade: v })} options={PROBABILIDADES} /></Field>
        <Field label="Severidade"><Choice value={r.severidade ?? ""} onChange={(v) => setR({ ...r, severidade: v })} options={SEVERIDADES} /></Field>
        {longo("fonte_geradora", "Fonte geradora")}
        {longo("medidas_controle", "Medidas de controle")}
        {longo("consequencias", "Possíveis danos")}
        {longo("observacoes", "Observações")}
      </div>
    </Modal>
  )
}

function Resultado({ r, empresaId }: { r: ResultadoImportacao; empresaId: string }) {
  const t = r.total
  const linhas = [
    { nome: "Responsáveis técnicos", c: t.responsaveis, href: "ambientes" },
    { nome: "Ambientes", c: t.ambientes, href: "ambientes" },
    { nome: "GHEs", c: t.ghes, href: "ghe", extra: t.ghes.inativos ? `${t.ghes.inativos} inativo(s), a completar` : "" },
    { nome: "Riscos", c: t.riscos, href: "riscos" },
    { nome: "EPIs", c: t.epis, href: "epis" },
  ]
  return (
    <div className="space-y-6">
      <DashboardHeader title="PGR importado" subtitle="Os dados já estão no cadastro. Nada foi enviado ao eSocial." />
      <ul className="divide-y divide-border rounded-xl border border-border bg-card">
        {linhas.map((l) => (
          <li key={l.nome} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 p-4 text-sm">
            <span className="font-medium">{l.nome}</span>
            <span className="flex-1 text-muted-foreground">
              {l.c.criados} gravado(s){l.c.existentes ? `, ${l.c.existentes} já existia(m)` : ""}{l.extra ? ` · ${l.extra}` : ""}
            </span>
            <Link href={`/empresa/${empresaId}/${l.href}`} className="text-brand-strong hover:underline">Abrir</Link>
          </li>
        ))}
        {r.documentoId && (
          <li className="flex items-center justify-between gap-4 p-4 text-sm">
            <span className="font-medium">Rascunho do PGR criado</span>
            <Link href={`/empresa/${empresaId}/documentos/pgr/${r.documentoId}`} className="text-brand-strong hover:underline">Abrir</Link>
          </li>
        )}
      </ul>
    </div>
  )
}
