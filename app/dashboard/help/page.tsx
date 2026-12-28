"use client"

import Link from "next/link"
import { Mail, MessageCircle } from "lucide-react"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { DashboardHeader } from "@/components/visual-components"
import { EMAIL, TELEFONE, WHATSAPP_URL } from "@/components/site/contato"
import { GRUPOS, VISAO_GERAL, type ItemNav } from "@/lib/navegacao"

const PASSOS: { titulo: string; texto: string; onde: string }[] = [
  { titulo: "Cadastre a empresa", texto: "Informe o CNPJ e os dados do empregador.", onde: "Administração > Cadastro de empresas" },
  { titulo: "Cadastre o certificado digital", texto: "Envie o arquivo A1 (.pfx ou .p12) da empresa ou use a procuração eletrônica.", onde: "Administração > Certificados digitais" },
  { titulo: "Importe os funcionários", texto: "Baixe os eventos no portal do eSocial e importe o arquivo ZIP.", onde: "Pessoas > Importar do eSocial" },
  { titulo: "Monte os ambientes e os GHEs", texto: "Cadastre os locais, quem assina os registros e os cargos com a mesma exposição.", onde: "Riscos e ambientes" },
  { titulo: "Gere os eventos", texto: "Use o S-2240 em lote para vários trabalhadores e registre ASO, toxicológico e CAT.", onde: "eSocial > Novo evento" },
  { titulo: "Envie e consulte o retorno", texto: "Transmita os prontos e, minutos depois, consulte os que aguardam retorno.", onde: "eSocial > Prontos para enviar" },
]

const PERGUNTAS: [string, string][] = [
  ["Um evento foi recusado. E agora?", "Abra eSocial > Com erro e clique no nome do trabalhador para ler a mensagem do eSocial. Corrija o cadastro indicado, gere o XML de novo e envie."],
  ["O S-2240 pode ser enviado antes da admissão?", "Não. O eSocial só aceita o S-2240 se já tiver recebido o S-1000 do empregador e o vínculo do trabalhador (S-2200 ou S-2300). A matrícula precisa ser idêntica à informada na admissão."],
  ["Como os vencimentos são calculados?", "O ASO usa a data do próximo exame ou, sem ela, um ano após o último. O toxicológico usa 30 meses. Treinamentos usam a validade do certificado e EPIs, a validade do CA. A visão geral mostra o que venceu e o que vence nos próximos 30 dias."],
  ["Como troco de empresa sem sair da tela?", "Clique no nome da empresa, no topo. A mesma tela abre com os dados da empresa escolhida."],
  ["Tem um jeito mais rápido de achar um funcionário?", "Aperte Ctrl+K em qualquer tela e digite parte do nome ou do CPF. A mesma busca encontra telas e empresas."],
]

const telas = (itens: ItemNav[]) => itens.filter((i) => !i.destino.includes("?"))

export default function HelpPage() {
  return (
    <div>
      <DashboardHeader title="Ajuda" subtitle="Do cadastro da empresa ao envio dos eventos, e onde fica cada coisa." />
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <section className="rounded-xl border border-border bg-card shadow-card">
            <h2 className="border-b border-border px-5 py-4 text-base font-semibold">Primeiros passos em uma empresa</h2>
            <ol className="divide-y divide-border">
              {PASSOS.map((p, i) => (
                <li key={p.titulo} className="flex gap-4 px-5 py-3.5">
                  <span className="w-4 shrink-0 text-sm font-semibold tabular-nums text-brand-strong">{i + 1}</span>
                  <div>
                    <p className="text-sm font-medium text-foreground">{p.titulo}</p>
                    <p className="text-sm text-muted-foreground">{p.texto}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">No menu: {p.onde}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
          <section className="rounded-xl border border-border bg-card px-5 pb-2 pt-4 shadow-card">
            <h2 className="text-base font-semibold">Perguntas frequentes</h2>
            <Accordion type="single" collapsible className="w-full">
              {PERGUNTAS.map(([p, r]) => (
                <AccordionItem key={p} value={p}>
                  <AccordionTrigger className="text-left text-foreground">{p}</AccordionTrigger>
                  <AccordionContent className="max-w-prose text-muted-foreground">{r}</AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </section>
        </div>
        <div className="space-y-6">
          <section className="rounded-xl border border-border bg-card p-5 shadow-card">
            <h2 className="text-base font-semibold">Onde fica cada coisa</h2>
            <dl className="mt-3 space-y-3 text-sm">
              <div>
                <dt className="font-medium text-foreground">{VISAO_GERAL.label}</dt>
                <dd className="text-muted-foreground">{VISAO_GERAL.descricao}</dd>
              </div>
              {GRUPOS.map((g) => (
                <div key={g.id}>
                  <dt className="font-medium text-foreground">{g.label}</dt>
                  <dd className="text-muted-foreground">{telas(g.itens).map((i) => i.label).join(", ")}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section className="rounded-xl border border-border bg-card p-5 shadow-card">
            <h2 className="text-base font-semibold">Contato da MASTPROD</h2>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <Link href={WHATSAPP_URL} target="_blank" className="inline-flex items-center gap-2 text-brand-strong hover:underline">
                  <MessageCircle className="h-4 w-4" /> WhatsApp {TELEFONE}
                </Link>
              </li>
              <li>
                <Link href={`mailto:${EMAIL}`} className="inline-flex items-center gap-2 text-brand-strong hover:underline">
                  <Mail className="h-4 w-4" /> {EMAIL}
                </Link>
              </li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  )
}
