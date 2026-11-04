import Link from "next/link"
import { redirect } from "next/navigation"
import { Users, FileClock, Send, AlertCircle, ArrowRight, KeyRound, Download, Layers } from "lucide-react"
import { query } from "@/lib/server/db"
import { accessibleCompanyIds, requireUser } from "@/lib/server/access"
import { KpiCard, DashboardHeader } from "./esocial/components/visual-components"
import { cn } from "@/lib/utils"

export const dynamic = "force-dynamic"

interface LinhaEmpresa {
  id: string
  razao_social: string
  cnpj: string
  ativos: number
  vinculos: number
  sem_s2240: number
  prontos: number
  aguardando: number
  com_erro: number
  processados: number
  cert_valido_ate: string | null
  cert_vencido_em: string | null
}

const DIA = 24 * 60 * 60 * 1000
const fmt = (d: string | null) => (d ? new Date(d).toLocaleDateString("pt-BR") : "—")
const num = (n: number) => n.toLocaleString("pt-BR")

async function carregar(): Promise<LinhaEmpresa[]> {
  let user
  try {
    user = await requireUser()
  } catch {
    redirect("/login")
  }
  const ids = await accessibleCompanyIds(user)
  return query<LinhaEmpresa>(
    `SELECT e.id, e.razao_social, e.cnpj,
            (SELECT count(*) FROM funcionarios f WHERE f.empresa_id = e.id AND f.status = 'ativo')::int AS ativos,
            (SELECT count(*) FROM funcionario_vinculos v WHERE v.empresa_id = e.id AND v.status = 'ativo')::int AS vinculos,
            (SELECT count(*) FROM funcionario_vinculos v
              WHERE v.empresa_id = e.id AND v.status = 'ativo' AND v.matricula IS NOT NULL
                AND NOT EXISTS (SELECT 1 FROM esocial_eventos ev
                                 WHERE ev.funcionario_id = v.funcionario_id AND ev.tipo_evento = 'S-2240'
                                   AND position('<matricula>' || v.matricula || '</matricula>' IN coalesce(ev.xml_envio, '')) > 0))::int AS sem_s2240,
            (SELECT count(*) FROM esocial_eventos ev WHERE ev.empresa_id = e.id AND ev.status IN ('pendente', 'rascunho', 'validado'))::int AS prontos,
            (SELECT count(*) FROM esocial_eventos ev WHERE ev.empresa_id = e.id AND ev.status IN ('enviado', 'processando'))::int AS aguardando,
            (SELECT count(*) FROM esocial_eventos ev WHERE ev.empresa_id = e.id AND ev.status IN ('erro', 'rejeitado'))::int AS com_erro,
            (SELECT count(*) FROM esocial_eventos ev WHERE ev.empresa_id = e.id AND ev.status IN ('processado', 'importado'))::int AS processados,
            (SELECT max(c.valid_to) FROM company_certificates cc JOIN certificates c ON c.id = cc.certificate_id
              WHERE cc.company_id = e.id AND (c.valid_to IS NULL OR c.valid_to > now())) AS cert_valido_ate,
            (SELECT max(c.valid_to) FROM company_certificates cc JOIN certificates c ON c.id = cc.certificate_id
              WHERE cc.company_id = e.id) AS cert_vencido_em
       FROM empresas e
      WHERE $1::uuid[] IS NULL OR e.id = ANY($1::uuid[])
      ORDER BY e.razao_social`,
    [ids]
  )
}

function Certificado({ valido, vencido }: { valido: string | null; vencido: string | null }) {
  if (valido) {
    const dias = Math.floor((new Date(valido).getTime() - Date.now()) / DIA)
    return (
      <span className={cn("text-xs font-medium", dias <= 30 ? "text-warning" : "text-success")}>
        {dias <= 30 ? `Vence em ${dias} dia${dias === 1 ? "" : "s"}` : `Ativo até ${fmt(valido)}`}
      </span>
    )
  }
  return (
    <Link href="/dashboard/settings" className="text-xs font-medium text-destructive hover:underline">
      {vencido ? `Vencido em ${fmt(vencido)}` : "Cadastrar certificado"}
    </Link>
  )
}

export default async function DashboardPage() {
  const empresas = await carregar()
  const soma = (k: keyof LinhaEmpresa) => empresas.reduce((acc, e) => acc + Number(e[k] || 0), 0)
  const semCertificado = empresas.filter((e) => !e.cert_valido_ate)

  const passos = [
    {
      feito: soma("ativos") > 0,
      titulo: "Importar os funcionários do eSocial",
      texto: "Baixe os eventos no portal do eSocial e importe o ZIP em Funcionários.",
      href: "/dashboard/employees",
      acao: "Ir para Funcionários",
      icon: Download,
    },
    {
      feito: soma("ativos") > 0 && soma("sem_s2240") === 0,
      titulo: "Gerar o S-2240 de quem ainda não tem",
      texto:
        soma("sem_s2240") > 0
          ? `${num(soma("sem_s2240"))} vínculo(s) ativo(s) sem S-2240. Gere em lote a partir de um modelo.`
          : "Todos os vínculos ativos já têm S-2240.",
      href: "/dashboard/esocial",
      acao: "Gerar em lote",
      icon: Layers,
    },
    {
      feito: empresas.length > 0 && semCertificado.length === 0,
      titulo: "Cadastrar o certificado digital",
      texto:
        semCertificado.length > 0
          ? `${semCertificado.length} empresa(s) sem certificado ativo. Cadastre uma vez; vale até vencer.`
          : "Todas as empresas têm certificado ativo.",
      href: "/dashboard/settings",
      acao: "Abrir Configurações",
      icon: KeyRound,
    },
    {
      feito: soma("prontos") === 0 && soma("processados") > 0,
      titulo: "Enviar os eventos e acompanhar o retorno",
      texto:
        soma("prontos") > 0
          ? `${num(soma("prontos"))} evento(s) prontos para enviar.`
          : "Nenhum evento aguardando envio.",
      href: "/dashboard/esocial",
      acao: "Ver eventos",
      icon: Send,
    },
  ]

  return (
    <div className="space-y-8">
      <DashboardHeader title="Visão geral" subtitle="Situação das empresas no eSocial e o que falta fazer." />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard title="Funcionários ativos" value={num(soma("ativos"))} icon={Users} description={`${num(soma("vinculos"))} vínculos ativos`} />
        <KpiCard title="Vínculos sem S-2240" value={num(soma("sem_s2240"))} icon={FileClock} description="Precisam de evento de exposição" />
        <KpiCard title="Prontos para enviar" value={num(soma("prontos"))} icon={Send} description={`${num(soma("aguardando"))} aguardando retorno`} />
        <KpiCard title="Com erro" value={num(soma("com_erro"))} icon={AlertCircle} description="Rejeitados pelo eSocial" />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <section className="xl:col-span-2 bg-card border border-border rounded-xl shadow-card overflow-hidden">
          <div className="px-6 py-4 border-b border-border flex items-center justify-between">
            <h2 className="text-base font-semibold text-foreground">Empresas</h2>
            <Link href="/dashboard/companies" className="text-sm text-brand-strong hover:underline inline-flex items-center gap-1">
              Gerenciar <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {empresas.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm font-medium text-foreground">Nenhuma empresa cadastrada</p>
              <Link href="/dashboard/companies" className="text-sm text-brand-strong hover:underline mt-1 inline-block">
                Cadastrar a primeira empresa
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm tabular-nums">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-[0.04em] text-muted-foreground bg-muted/60">
                    <th className="px-6 py-3 font-medium">Empresa</th>
                    <th className="px-3 py-3 font-medium text-right">Ativos</th>
                    <th className="px-3 py-3 font-medium text-right">Sem S-2240</th>
                    <th className="px-3 py-3 font-medium text-right">A enviar</th>
                    <th className="px-3 py-3 font-medium text-right">Erros</th>
                    <th className="px-6 py-3 font-medium">Certificado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {empresas.map((e) => (
                    <tr key={e.id} className="hover:bg-muted/40">
                      <td className="px-6 py-3.5">
                        <p className="font-medium text-foreground">{e.razao_social}</p>
                        <p className="text-xs text-muted-foreground">CNPJ {e.cnpj}</p>
                      </td>
                      <td className="px-3 py-3.5 text-right text-foreground">{num(e.ativos)}</td>
                      <td className={cn("px-3 py-3.5 text-right", e.sem_s2240 ? "text-warning font-medium" : "text-muted-foreground")}>{num(e.sem_s2240)}</td>
                      <td className="px-3 py-3.5 text-right text-foreground">{num(e.prontos)}</td>
                      <td className={cn("px-3 py-3.5 text-right", e.com_erro ? "text-destructive font-medium" : "text-muted-foreground")}>{num(e.com_erro)}</td>
                      <td className="px-6 py-3.5">
                        <Certificado valido={e.cert_valido_ate} vencido={e.cert_vencido_em} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="bg-card border border-border rounded-xl shadow-card">
          <div className="px-6 py-4 border-b border-border">
            <h2 className="text-base font-semibold text-foreground">Próximos passos</h2>
            <p className="text-xs text-muted-foreground mt-0.5">O caminho do cadastro até o envio</p>
          </div>
          <ol className="p-3">
            {passos.map((p, i) => {
              const Icon = p.icon
              return (
                <li key={p.titulo} className="flex gap-3 rounded-lg p-3">
                  <div
                    className={cn(
                      "w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-xs font-semibold",
                      p.feito ? "bg-success/10 text-success" : "bg-brand-soft text-brand-strong"
                    )}
                  >
                    {p.feito ? "✓" : i + 1}
                  </div>
                  <div className="min-w-0">
                    <p className={cn("text-sm font-medium", p.feito ? "text-muted-foreground" : "text-foreground")}>{p.titulo}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{p.texto}</p>
                    {!p.feito && (
                      <Link href={p.href} className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-brand-strong hover:underline">
                        <Icon className="w-3.5 h-3.5" /> {p.acao}
                      </Link>
                    )}
                  </div>
                </li>
              )
            })}
          </ol>
        </section>
      </div>
    </div>
  )
}
