import type React from "react"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeft } from "lucide-react"
import { NOMES_BLOCO, tipoDocumento, type Bloco } from "@/lib/documentos/catalogo"
import { carregarDocumento, dadosDosBlocos, type Quadros } from "@/lib/server/documentos"
import { BotaoImprimir } from "./imprimir"

export const dynamic = "force-dynamic"

const dataBR = (d: string | null) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "—")
const conselho = (c: string | null) => (c === "1" ? "CRM" : c === "4" ? "CREA" : "Registro")
const fmtCpf = (c: string) => (/^\d{11}$/.test(c) ? c.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4") : c)
const fmtCnpj = (c: string) => (/^[0-9A-Z]{14}$/.test(c) ? c.replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, "$1.$2.$3/$4-$5") : c)

/** Visualização do documento no formato de impressão (A4). */
export default async function DocumentoImpressaoPage({ params }: { params: Promise<{ empresaId: string; tipo: string; docId: string }> }) {
  const { empresaId, tipo, docId } = await params
  const t = tipoDocumento(tipo)
  if (!t || !/^[0-9a-f-]{36}$/i.test(docId)) notFound()
  const doc = await carregarDocumento(docId)
  if (!doc || doc.empresa_id !== empresaId || doc.tipo !== tipo) notFound()

  // Emitido: quadros como estavam na emissão. Rascunho: cadastros de agora.
  const q: Quadros = doc.status === "emitido" && doc.quadros ? doc.quadros : await dadosDosBlocos(empresaId, t.blocos)
  const e = q.empresa
  let n = 0

  return (
    <div className="relatorio documento-sst space-y-6 max-w-4xl mx-auto">
      <div className="no-print flex items-center justify-between gap-3">
        <Link href={`/empresa/${empresaId}/documentos/${tipo}`} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="w-4 h-4" /> Voltar ao {t.sigla}
        </Link>
        <BotaoImprimir />
      </div>

      {doc.status === "rascunho" && (
        <p className="rounded-lg border border-warning/30 bg-warning/8 px-4 py-2 text-sm text-warning">
          Rascunho (versão {doc.versao}): ainda não emitido.
        </p>
      )}

      <article className="rounded-xl border border-border bg-white text-neutral-900 p-8 sm:p-10 space-y-8 print:border-0 print:p-0">
        <header className="border-b-2 border-neutral-900 pb-5">
          <p className="text-xs uppercase tracking-[0.12em] text-neutral-500">{t.nome}{t.norma ? ` · ${t.norma}` : ""}</p>
          <h1 className="mt-1 text-2xl font-bold leading-tight">{doc.titulo}</h1>
          <dl className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-1 text-sm">
            <Item rotulo="Empresa">{e.razao_social}</Item>
            <Item rotulo="CNPJ">{fmtCnpj(e.cnpj)}</Item>
            {e.endereco && <Item rotulo="Endereço">{[e.endereco, e.cidade, e.estado].filter(Boolean).join(", ")}</Item>}
            {e.cnae && <Item rotulo="CNAE">{e.cnae}</Item>}
            <Item rotulo="Versão">{doc.versao}</Item>
            <Item rotulo="Emissão">{dataBR(doc.data_emissao)}</Item>
            <Item rotulo="Validade">{doc.validade ? dataBR(doc.validade) : "Indeterminada"}</Item>
          </dl>
        </header>

        {doc.secoes.map((s) => (
          <section key={`s${n}`} className="space-y-2 break-inside-avoid">
            <h2 className="text-base font-bold">{++n}. {s.titulo}</h2>
            {s.texto.trim() ? (
              s.texto.split(/\n{2,}/).map((p, i) => <p key={i} className="text-sm leading-relaxed whitespace-pre-line text-justify">{p}</p>)
            ) : (
              <p className="text-sm italic text-neutral-400">Seção não preenchida.</p>
            )}
          </section>
        ))}

        {t.blocos.map((b) => (
          <Quadro key={b} numero={++n} bloco={b} q={q} />
        ))}

        <footer className="pt-16 break-inside-avoid">
          <div className="mx-auto w-80 border-t border-neutral-900 pt-2 text-center text-sm">
            <p className="font-semibold">{doc.responsavel_nome || "Responsável técnico"}</p>
            {doc.responsavel_registro && <p className="text-neutral-600">{doc.responsavel_registro}</p>}
          </div>
        </footer>
      </article>
    </div>
  )
}

function Item({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-2">
      <dt className="text-neutral-500 shrink-0">{rotulo}:</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  )
}

function Tabela({ cab, linhas, vazio }: { cab: string[]; linhas: React.ReactNode[][]; vazio: string }) {
  if (!linhas.length) return <p className="text-sm italic text-neutral-500">{vazio}</p>
  return (
    <table className="w-full text-xs border-collapse">
      <thead>
        <tr>{cab.map((c) => <th key={c} className="border border-neutral-300 bg-neutral-100 px-2 py-1.5 text-left font-semibold">{c}</th>)}</tr>
      </thead>
      <tbody>
        {linhas.map((l, i) => (
          <tr key={i}>{l.map((c, j) => <td key={j} className="border border-neutral-300 px-2 py-1.5 align-top">{c ?? "—"}</td>)}</tr>
        ))}
      </tbody>
    </table>
  )
}

function Quadro({ numero, bloco, q }: { numero: number; bloco: Bloco; q: Quadros }) {
  let corpo: React.ReactNode
  switch (bloco) {
    case "ghes":
      corpo = q.ghes.length ? (
        <div className="space-y-4">
          {q.ghes.map((g) => (
            <div key={g.nome} className="space-y-2 break-inside-avoid">
              <p className="text-sm"><strong>{g.nome}</strong> · {g.setor} · {g.trabalhadores} trabalhador(es)</p>
              <p className="text-xs"><span className="text-neutral-500">Cargos:</span> {g.cargos.join(", ") || "—"}</p>
              <p className="text-xs"><span className="text-neutral-500">Atividades:</span> {g.atividades}</p>
              <Tabela
                cab={["Agente (Tabela 24)", "Descrição", "Avaliação", "EPC", "EPI"]}
                linhas={g.agentes.map((a) => [a.codigo === "09.01.001" ? "09.01.001 - Ausência de agente nocivo" : a.codigo, a.descricao, a.avaliacao, a.epc, a.epi])}
                vazio="Sem agentes."
              />
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm italic text-neutral-500">Nenhum GHE cadastrado.</p>
      )
      break
    case "riscos":
      corpo = (
        <Tabela
          cab={["Risco", "Tipo", "Setor", "Fonte geradora", "Severidade", "Probabilidade", "Medidas de controle"]}
          linhas={q.riscos.map((r) => [r.nome_risco, r.tipo, r.setor, r.fonte_geradora, r.severidade, r.probabilidade, r.medidas_controle])}
          vazio="Nenhum risco ativo no inventário."
        />
      )
      break
    case "medicos":
      corpo = (
        <Tabela
          cab={["Nome", "CRM", "Função", "Clínica"]}
          linhas={q.medicos.map((m) => [m.nome, `${m.crm}/${m.uf_crm}`, m.coordenador_pcmso ? "Coordenador do PCMSO" : "Examinador", m.clinica])}
          vazio="Nenhum médico cadastrado."
        />
      )
      break
    case "responsaveis":
      corpo = (
        <Tabela
          cab={["Nome", "CPF", "Registro"]}
          linhas={q.responsaveis.map((r) => [r.nome, fmtCpf(r.cpf), r.nr_oc ? `${conselho(r.ide_oc)} ${r.nr_oc}${r.uf_oc ? `/${r.uf_oc}` : ""}` : null])}
          vazio="Nenhum responsável cadastrado."
        />
      )
      break
    case "cargos":
      corpo = <Tabela cab={["Cargo", "Trabalhadores ativos"]} linhas={q.cargos.map((c) => [c.cargo, c.total])} vazio="Nenhum cargo informado." />
      break
    case "epis":
      corpo = (
        <Tabela
          cab={["EPI", "Proteção", "CA", "Validade do CA"]}
          linhas={q.epis.map((x) => [x.nome, x.tipo_protecao, x.certificado_aprovacao, dataBR(x.validade)])}
          vazio="Nenhum EPI cadastrado."
        />
      )
      break
  }
  return (
    <section className="space-y-2">
      <h2 className="text-base font-bold">{numero}. {NOMES_BLOCO[bloco]}</h2>
      {corpo}
    </section>
  )
}
