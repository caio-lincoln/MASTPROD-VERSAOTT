import Link from "next/link"
import { notFound } from "next/navigation"
import { Users, FileClock, Send, AlertCircle, KeyRound, Download, Layers, CheckCircle2, MapPinned, FileText } from "lucide-react"
import { painelEmpresas } from "@/lib/server/painel"
import { KpiCard, DashboardHeader } from "@/components/visual-components"
import { cn } from "@/lib/utils"

export const dynamic = "force-dynamic"

const DIA = 24 * 60 * 60 * 1000
const fmt = (d: string | null) => (d ? new Date(d).toLocaleDateString("pt-BR") : "—")
const num = (n: number) => n.toLocaleString("pt-BR")

/** Visão geral de uma empresa (o acesso já foi conferido no layout). */
export default async function EmpresaPage({ params }: { params: Promise<{ empresaId: string }> }) {
  const { empresaId } = await params
  const [e] = await painelEmpresas([empresaId])
  if (!e) notFound()
  const base = `/empresa/${empresaId}`

  const diasCert = e.cert_valido_ate ? Math.floor((new Date(e.cert_valido_ate).getTime() - Date.now()) / DIA) : null

  const passos = [
    {
      feito: e.ativos > 0,
      titulo: "Importar os funcionários do eSocial",
      texto: e.ativos > 0 ? `${num(e.ativos)} funcionários ativos importados.` : "Baixe os eventos no portal do eSocial e importe o ZIP em Funcionários.",
      href: `${base}/funcionarios`,
      acao: "Ir para Funcionários",
      icon: Download,
    },
    {
      feito: e.ativos > 0 && e.sem_s2240 === 0,
      titulo: "Gerar o S-2240 de quem ainda não tem",
      texto: e.sem_s2240 > 0 ? `${num(e.sem_s2240)} vínculo(s) ativo(s) sem S-2240.` : "Todos os vínculos ativos já têm S-2240.",
      href: `${base}/eventos`,
      acao: "Gerar em lote",
      icon: Layers,
    },
    {
      feito: !!e.cert_valido_ate,
      titulo: "Ter um certificado digital ativo",
      texto: e.cert_valido_ate ? `Ativo até ${fmt(e.cert_valido_ate)}.` : "Cadastre o certificado A1 uma vez; vale até vencer.",
      href: "/dashboard/settings",
      acao: "Abrir Configurações",
      icon: KeyRound,
    },
    {
      feito: e.prontos === 0 && e.processados > 0,
      titulo: "Enviar os eventos e acompanhar o retorno",
      texto: e.prontos > 0 ? `${num(e.prontos)} evento(s) prontos para enviar.` : "Nenhum evento aguardando envio.",
      href: `${base}/eventos`,
      acao: "Ver eventos",
      icon: Send,
    },
  ]

  const atalhos = [
    { href: `${base}/eventos`, titulo: "Eventos SST", texto: "Gerar, enviar e acompanhar", icon: FileText },
    { href: `${base}/funcionarios`, titulo: "Funcionários", texto: "Trabalhadores e vínculos", icon: Users },
    { href: `${base}/ambientes`, titulo: "Ambientes e responsáveis", texto: "Locais e responsáveis técnicos", icon: MapPinned },
  ]

  return (
    <div className="space-y-8">
      <DashboardHeader title={e.razao_social} subtitle={`CNPJ ${e.cnpj}`} />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard title="Funcionários ativos" value={num(e.ativos)} icon={Users} description={`${num(e.vinculos)} vínculos ativos`} />
        <KpiCard title="Vínculos sem S-2240" value={num(e.sem_s2240)} icon={FileClock} description="Precisam de evento de exposição" />
        <KpiCard title="Prontos para enviar" value={num(e.prontos)} icon={Send} description={`${num(e.aguardando)} aguardando · ${num(e.processados)} processado(s)`} />
        <KpiCard title="Com erro" value={num(e.com_erro)} icon={AlertCircle} description="Recusados pelo eSocial" />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <section className="xl:col-span-2 bg-card border border-border rounded-xl shadow-card">
          <div className="px-6 py-4 border-b border-border">
            <h2 className="text-base font-semibold text-foreground">Próximos passos</h2>
            <p className="text-xs text-muted-foreground mt-0.5">Do cadastro até o envio ao eSocial</p>
          </div>
          <ol className="p-3 grid grid-cols-1 md:grid-cols-2 gap-1">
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
                    {p.feito ? <CheckCircle2 className="w-4 h-4" /> : i + 1}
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

        <section className="space-y-3">
          <div className="bg-card border border-border rounded-xl shadow-card p-5">
            <div className="flex items-center gap-2 text-muted-foreground">
              <KeyRound className="w-4 h-4" />
              <p className="text-sm font-medium">Certificado digital</p>
            </div>
            <p
              className={cn(
                "mt-2 text-lg font-semibold",
                !e.cert_valido_ate ? "text-destructive" : diasCert !== null && diasCert <= 30 ? "text-warning" : "text-success"
              )}
            >
              {e.cert_valido_ate ? (diasCert !== null && diasCert <= 30 ? `Vence em ${diasCert} dias` : `Ativo até ${fmt(e.cert_valido_ate)}`) : "Sem certificado"}
            </p>
            <Link href="/dashboard/settings" className="text-xs text-brand-strong hover:underline">
              Gerenciar em Configurações
            </Link>
          </div>
          {atalhos.map((a) => {
            const Icon = a.icon
            return (
              <Link key={a.href} href={a.href} className="flex items-center gap-3 bg-card border border-border rounded-xl shadow-card p-4 hover:border-primary transition-colors">
                <span className="w-9 h-9 rounded-lg bg-brand-soft text-brand-strong flex items-center justify-center shrink-0">
                  <Icon className="w-[18px] h-[18px]" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-foreground">{a.titulo}</span>
                  <span className="block text-xs text-muted-foreground">{a.texto}</span>
                </span>
              </Link>
            )
          })}
        </section>
      </div>
    </div>
  )
}
