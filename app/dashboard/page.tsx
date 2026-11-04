import Link from "next/link"
import { redirect } from "next/navigation"
import { Users, FileClock, Send, AlertCircle, ArrowRight, Plus } from "lucide-react"
import { accessibleCompanyIds, requireUser } from "@/lib/server/access"
import { painelEmpresas, type LinhaEmpresa } from "@/lib/server/painel"
import { KpiCard, DashboardHeader } from "@/components/visual-components"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export const dynamic = "force-dynamic"

const DIA = 24 * 60 * 60 * 1000
const fmt = (d: string | null) => (d ? new Date(d).toLocaleDateString("pt-BR") : "—")
const num = (n: number) => n.toLocaleString("pt-BR")

function Certificado({ valido, vencido }: { valido: string | null; vencido: string | null }) {
  if (valido) {
    const dias = Math.floor((new Date(valido).getTime() - Date.now()) / DIA)
    return (
      <span className={cn("text-xs font-medium", dias <= 30 ? "text-warning" : "text-success")}>
        {dias <= 30 ? `Vence em ${dias} dia${dias === 1 ? "" : "s"}` : `Ativo até ${fmt(valido)}`}
      </span>
    )
  }
  return <span className="text-xs font-medium text-destructive">{vencido ? `Vencido em ${fmt(vencido)}` : "Sem certificado"}</span>
}

/** Todas as empresas: resumo de cada uma, com acesso direto à área da empresa. */
export default async function TodasEmpresasPage() {
  let user
  try {
    user = await requireUser()
  } catch {
    redirect("/login")
  }
  const empresas = await painelEmpresas(await accessibleCompanyIds(user))
  const soma = (k: keyof LinhaEmpresa) => empresas.reduce((acc, e) => acc + Number(e[k] || 0), 0)

  return (
    <div className="space-y-8">
      <DashboardHeader title="Todas as empresas" subtitle="Escolha uma empresa para trabalhar. Cada empresa tem a sua área separada.">
        <Button asChild variant="outline">
          <Link href="/dashboard/companies">
            <Plus className="w-4 h-4" /> Cadastrar empresa
          </Link>
        </Button>
      </DashboardHeader>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard title="Funcionários ativos" value={num(soma("ativos"))} icon={Users} description={`em ${empresas.length} empresa(s)`} />
        <KpiCard title="Vínculos sem S-2240" value={num(soma("sem_s2240"))} icon={FileClock} description="Precisam de evento de exposição" />
        <KpiCard title="Prontos para enviar" value={num(soma("prontos"))} icon={Send} description={`${num(soma("aguardando"))} aguardando retorno`} />
        <KpiCard title="Com erro" value={num(soma("com_erro"))} icon={AlertCircle} description="Recusados pelo eSocial" />
      </div>

      {empresas.length === 0 ? (
        <section className="bg-card border border-border rounded-xl shadow-card px-6 py-12 text-center">
          <p className="text-sm font-medium text-foreground">Nenhuma empresa cadastrada</p>
          <Link href="/dashboard/companies" className="text-sm text-brand-strong hover:underline mt-1 inline-block">
            Cadastrar a primeira empresa
          </Link>
        </section>
      ) : (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {empresas.map((e) => (
            <Link
              key={e.id}
              href={`/empresa/${e.id}`}
              className="group bg-card border border-border rounded-xl shadow-card p-5 hover:border-primary transition-colors"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-base font-semibold text-foreground truncate">{e.razao_social}</p>
                  <p className="text-xs text-muted-foreground tabular-nums">CNPJ {e.cnpj}</p>
                </div>
                <span className="inline-flex items-center gap-1 text-sm text-brand-strong shrink-0">
                  Abrir <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                </span>
              </div>
              <dl className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm tabular-nums">
                <div>
                  <dt className="text-xs text-muted-foreground">Ativos</dt>
                  <dd className="font-medium text-foreground">{num(e.ativos)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Sem S-2240</dt>
                  <dd className={cn("font-medium", e.sem_s2240 ? "text-warning" : "text-foreground")}>{num(e.sem_s2240)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">A enviar</dt>
                  <dd className="font-medium text-foreground">{num(e.prontos)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Erros</dt>
                  <dd className={cn("font-medium", e.com_erro ? "text-destructive" : "text-foreground")}>{num(e.com_erro)}</dd>
                </div>
              </dl>
              <div className="mt-3 pt-3 border-t border-border">
                <Certificado valido={e.cert_valido_ate} vencido={e.cert_vencido_em} />
              </div>
            </Link>
          ))}
        </section>
      )}
    </div>
  )
}
