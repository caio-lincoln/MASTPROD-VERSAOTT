import Link from "next/link"
import { redirect } from "next/navigation"
import { ChevronRight, CircleCheck, Plus } from "lucide-react"
import { accessibleCompanyIds, requireUser } from "@/lib/server/access"
import { painelEmpresas, type LinhaEmpresa } from "@/lib/server/painel"
import { alertasEmpresa } from "@/lib/server/alertas"
import { diasDoCertificado } from "@/lib/pendencias"
import { fmtCnpj } from "@/lib/navegacao"
import { DashboardHeader } from "@/components/visual-components"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export const dynamic = "force-dynamic"

const num = (n: number) => n.toLocaleString("pt-BR")
const fmt = (d: string) => new Date(d).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })

type Linha = LinhaEmpresa & { vencidos: number }

function Certificado({ e }: { e: Linha }) {
  const dias = diasDoCertificado(e.cert_valido_ate)
  if (dias === null) return <span className="font-medium text-destructive">{e.cert_vencido_em ? `vencido em ${fmt(e.cert_vencido_em)}` : "sem certificado"}</span>
  if (dias <= 30) return <span className="font-medium text-warning">vence em {num(dias)} {dias === 1 ? "dia" : "dias"}</span>
  return <span className="text-muted-foreground">até {fmt(e.cert_valido_ate!)}</span>
}

/** Todas as empresas, lado a lado: quem precisa de atenção vem primeiro. */
export default async function TodasEmpresasPage() {
  let user
  try {
    user = await requireUser()
  } catch {
    redirect("/login")
  }
  const painel = await painelEmpresas(await accessibleCompanyIds(user))
  const empresas: Linha[] = await Promise.all(painel.map(async (e) => ({ ...e, vencidos: (await alertasEmpresa(e.id)).vencidos })))
  const urgencia = (e: Linha) => (e.com_erro ? 4 : 0) + (e.cert_valido_ate ? 0 : 2) + (e.vencidos ? 1 : 0)
  empresas.sort((a, b) => urgencia(b) - urgencia(a) || a.razao_social.localeCompare(b.razao_social, "pt-BR"))
  const soma = (k: "ativos" | "sem_s2240" | "prontos" | "aguardando" | "com_erro" | "vencidos") => empresas.reduce((acc, e) => acc + e[k], 0)

  const colunas = [
    { k: "ativos", titulo: "Funcionários", sub: "funcionarios", cor: "text-foreground" },
    { k: "com_erro", titulo: "Com erro", sub: "eventos?situacao=erros", cor: "text-destructive" },
    { k: "vencidos", titulo: "Vencidos", sub: "", cor: "text-destructive" },
    { k: "sem_s2240", titulo: "Sem S-2240", sub: "eventos?novo=lote", cor: "text-warning" },
    { k: "prontos", titulo: "A enviar", sub: "eventos?situacao=prontos", cor: "text-warning" },
    { k: "aguardando", titulo: "Aguardando", sub: "eventos?situacao=aguardando", cor: "text-info" },
  ] as const
  const hrefColuna = (e: Linha, sub: string) => `/empresa/${e.id}${sub ? `/${sub}` : "#vencimentos"}`

  return (
    <div>
      <DashboardHeader title="Todas as empresas" subtitle="Quem tem erro de envio, certificado faltando ou itens vencidos aparece primeiro.">
        <Button asChild variant="outline">
          <Link href="/dashboard/companies">
            <Plus className="w-4 h-4" /> Cadastrar empresa
          </Link>
        </Button>
      </DashboardHeader>

      {empresas.length === 0 ? (
        <section className="bg-card border border-border rounded-xl shadow-card px-6 py-12 text-center">
          <p className="text-sm font-medium text-foreground">Nenhuma empresa cadastrada</p>
          <Link href="/dashboard/companies" className="text-sm text-brand-strong hover:underline mt-1 inline-block">
            Cadastrar a primeira empresa
          </Link>
        </section>
      ) : (
        <>
          <section className="hidden overflow-x-auto rounded-xl border border-border bg-card shadow-card lg:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th className="px-5 py-3 font-medium">Empresa</th>
                  {colunas.map((c) => (
                    <th key={c.k} className="px-3 py-3 text-right font-medium">
                      {c.titulo}
                    </th>
                  ))}
                  <th className="py-3 pl-6 pr-3 font-medium">Certificado</th>
                  <th className="w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {empresas.map((e) => (
                  <tr key={e.id} className="group hover:bg-accent/50">
                    <td className="px-5 py-4">
                      <Link href={`/empresa/${e.id}`} className="font-semibold text-foreground hover:text-brand-strong">
                        {e.razao_social}
                      </Link>
                      <p className="text-xs text-muted-foreground">{fmtCnpj(e.cnpj)}</p>
                    </td>
                    {colunas.map((c) => (
                      <td key={c.k} className="px-3 py-4 text-right">
                        {e[c.k] ? (
                          <Link href={hrefColuna(e, c.sub)} className={cn("font-medium hover:underline", c.cor)}>
                            {num(e[c.k])}
                          </Link>
                        ) : (
                          <span className="text-muted-foreground">0</span>
                        )}
                      </td>
                    ))}
                    <td className="whitespace-nowrap py-4 pl-6 pr-3 first-letter:uppercase">
                      <Certificado e={e} />
                    </td>
                    <td className="pr-4">
                      <Link href={`/empresa/${e.id}`} aria-label={`Abrir ${e.razao_social}`} className="block rounded-md p-1 text-muted-foreground group-hover:text-foreground">
                        <ChevronRight className="h-4 w-4" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
              {empresas.length > 1 && (
                <tfoot>
                  <tr className="border-t border-border bg-muted/50 font-medium">
                    <td className="px-5 py-3">Total de {num(empresas.length)} empresas</td>
                    {colunas.map((c) => (
                      <td key={c.k} className="px-3 py-3 text-right">
                        {num(soma(c.k))}
                      </td>
                    ))}
                    <td colSpan={2} />
                  </tr>
                </tfoot>
              )}
            </table>
          </section>

          <ul className="space-y-3 lg:hidden">
            {empresas.map((e) => {
              const abertos = colunas.filter((c) => c.k !== "ativos" && e[c.k])
              return (
                <li key={e.id}>
                  <Link href={`/empresa/${e.id}`} className="block rounded-xl border border-border bg-card p-4 shadow-card">
                    <p className="font-semibold text-foreground">{e.razao_social}</p>
                    <p className="text-xs tabular-nums text-muted-foreground">
                      {fmtCnpj(e.cnpj)}, {num(e.ativos)} funcionários
                    </p>
                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                      {abertos.length ? (
                        abertos.map((c) => (
                          <span key={c.k} className="text-muted-foreground">
                            {c.titulo} <span className={cn("font-medium tabular-nums", c.cor)}>{num(e[c.k])}</span>
                          </span>
                        ))
                      ) : (
                        <span className="flex items-center gap-1.5 text-success">
                          <CircleCheck className="h-4 w-4" /> Eventos em dia
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-sm">
                      <span className="text-muted-foreground">Certificado: </span>
                      <Certificado e={e} />
                    </p>
                  </Link>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </div>
  )
}
