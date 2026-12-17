import Link from "next/link"
import Image from "next/image"
import { IBM_Plex_Sans, Source_Serif_4 } from "next/font/google"
import { SiteHeader } from "@/components/site/site-header"
import { RiskMap } from "@/components/site/risk-map"
import { EMAIL, INSTAGRAM, TELEFONE, WHATSAPP_URL } from "@/components/site/contato"
import "@/components/site/site.css"

const serif = Source_Serif_4({ subsets: ["latin"], weight: ["400", "600", "700"], variable: "--font-serif-site", display: "swap" })
const plex = IBM_Plex_Sans({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-plex", display: "swap" })

const SERVICOS = [
  {
    grupo: "Programas e laudos",
    itens: [
      {
        nome: "PGR e gerenciamento de riscos",
        texto: "Inventário de riscos por setor e função, com plano de ação que diz o que corrigir primeiro e quem responde por isso.",
      },
      {
        nome: "PCMSO",
        texto: "Exames ocupacionais definidos a partir dos riscos reais do PGR, com o controle de periodicidade de cada trabalhador.",
      },
      {
        nome: "LTCAT",
        texto: "Laudo para aposentadoria especial, com as medições e os agentes nocivos que alimentam o S-2240.",
      },
      {
        nome: "Laudos de insalubridade e periculosidade",
        texto: "Avaliação quantitativa e qualitativa conforme NR-15 e NR-16, para pagar o adicional certo e sustentar a decisão.",
      },
    ],
  },
  {
    grupo: "Perícias",
    itens: [
      {
        nome: "Assistência técnica em perícias trabalhistas",
        texto: "Elaboração de quesitos, acompanhamento da diligência e parecer técnico fundamentado para a sua defesa.",
      },
    ],
  },
  {
    grupo: "Prevenção",
    itens: [
      {
        nome: "Investigação de acidentes",
        texto: "Análise de causa raiz depois de um acidente ou quase acidente, com medidas para que não se repita.",
      },
      {
        nome: "Treinamentos de NRs",
        texto: "Capacitação de trabalhadores, CIPA e lideranças, com certificado e registro para fiscalização.",
      },
    ],
  },
]

const ETAPAS = [
  {
    titulo: "Visita técnica",
    texto: "Um engenheiro percorre cada setor, conversa com quem executa o trabalho e levanta as funções e os processos.",
  },
  {
    titulo: "Avaliação e medições",
    texto: "Ruído, calor, agentes químicos e ergonomia são avaliados com equipamento calibrado quando a norma exige.",
  },
  {
    titulo: "Documentos assinados",
    texto: "PGR, PCMSO, LTCAT ou laudo entregues com ART e um plano de ação com prazos e responsáveis.",
  },
  {
    titulo: "Acompanhamento e eSocial",
    texto: "Os eventos de SST são enviados ao eSocial e os documentos são revisados quando a operação muda.",
  },
]

const EVENTOS = [
  { codigo: "S-2210", nome: "Comunicação de acidente de trabalho", texto: "A CAT enviada no prazo, com os dados do acidente e do atendimento." },
  { codigo: "S-2220", nome: "Monitoramento da saúde do trabalhador", texto: "Cada ASO admissional, periódico e demissional registrado." },
  { codigo: "S-2240", nome: "Condições ambientais do trabalho", texto: "Os agentes nocivos de cada função, iguais aos do LTCAT e do PGR." },
]

export default function LandingPage() {
  return (
    <div className={`site ${serif.variable} ${plex.variable} bg-white text-[var(--site-ink)] [font-family:var(--font-plex)]`}>
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded focus:bg-white focus:px-4 focus:py-2"
      >
        Ir para o conteúdo
      </a>
      <SiteHeader />

      <main id="conteudo">
        {/* Topo */}
        <section className="bg-[var(--site-ink)] text-white">
          <div className="mx-auto grid max-w-6xl items-center gap-14 px-5 pb-20 pt-16 md:px-8 lg:grid-cols-[1.05fr_1fr] lg:gap-16 lg:pb-28 lg:pt-24">
            <div>
              <h1 className="[font-family:var(--font-serif-site)] text-[2.6rem] font-semibold leading-[1.08] tracking-[-0.01em] sm:text-5xl lg:text-[3.6rem]">
                Engenharia de segurança para quem não pode parar de produzir.
              </h1>
              <p className="mt-6 max-w-[34rem] text-lg leading-relaxed text-[var(--site-mist)]">
                Programas, laudos, perícias e os eventos de SST do eSocial, feitos por engenheiros que vão até a sua
                operação. Atendemos empresas e órgãos públicos em todo o estado de Sergipe.
              </p>
              <div className="mt-9 flex flex-col gap-3 sm:flex-row">
                <a
                  href={WHATSAPP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-md bg-[var(--site-orange)] px-6 py-3.5 text-center font-semibold text-[var(--site-ink)] hover:bg-[#ff7d38] transition-colors"
                >
                  Falar no WhatsApp
                </a>
                <a
                  href="#servicos"
                  className="rounded-md border border-white/25 px-6 py-3.5 text-center font-medium text-white hover:border-white/60 transition-colors"
                >
                  Ver os serviços
                </a>
              </div>
            </div>

            <div className="rounded-xl bg-[var(--site-ink-2)] p-5 ring-1 ring-white/10 sm:p-7">
              <p className="mb-4 text-[13px] text-[var(--site-mist)]">
                Mapa de riscos (NR-5) de uma indústria fictícia
              </p>
              <RiskMap />
            </div>
          </div>
        </section>

        {/* Fatos */}
        <section aria-label="Sobre a MASTPROD" className="border-b border-[var(--site-line)] bg-[var(--site-paper)]">
          <dl className="mx-auto grid max-w-6xl gap-8 px-5 py-10 sm:grid-cols-3 md:px-8">
            <div>
              <dt className="text-sm text-[var(--site-steel)]">Responsável técnico</dt>
              <dd className="mt-1 text-lg font-medium">Eng. Ronaldo Bezerra</dd>
            </div>
            <div>
              <dt className="text-sm text-[var(--site-steel)]">Atendimento</dt>
              <dd className="mt-1 text-lg font-medium">Sede em Aracaju, visitas em todo Sergipe</dd>
            </div>
            <div>
              <dt className="text-sm text-[var(--site-steel)]">eSocial</dt>
              <dd className="mt-1 text-lg font-medium">Plataforma própria para os eventos de SST</dd>
            </div>
          </dl>
        </section>

        {/* Serviços */}
        <section id="servicos" className="scroll-mt-16 bg-white">
          <div className="mx-auto grid max-w-6xl gap-12 px-5 py-20 md:px-8 lg:grid-cols-[1fr_2fr] lg:py-28">
            <div className="lg:sticky lg:top-28 lg:self-start">
              <h2 className="[font-family:var(--font-serif-site)] text-4xl font-semibold leading-tight">O que fazemos</h2>
              <p className="mt-4 max-w-sm leading-relaxed text-[var(--site-steel)]">
                Segurança do trabalho tratada como parte do processo produtivo: cada documento parte do que acontece no
                chão da fábrica e vira ação, não papel arquivado.
              </p>
            </div>

            <div className="space-y-14">
              {SERVICOS.map((g) => (
                <div key={g.grupo}>
                  <h3 className="border-b-2 border-[var(--site-ink)] pb-3 text-[15px] font-semibold text-[var(--site-steel)]">
                    {g.grupo}
                  </h3>
                  <ul>
                    {g.itens.map((s) => (
                      <li
                        key={s.nome}
                        className="grid gap-2 border-b border-[var(--site-line)] py-6 md:grid-cols-[minmax(0,15rem)_1fr] md:gap-10"
                      >
                        <p className="[font-family:var(--font-serif-site)] text-xl font-semibold leading-snug">{s.nome}</p>
                        <p className="max-w-prose leading-relaxed text-[var(--site-steel)]">{s.texto}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Como trabalhamos */}
        <section id="como-trabalhamos" className="scroll-mt-16 bg-[var(--site-paper)]">
          <div className="mx-auto max-w-6xl px-5 py-20 md:px-8 lg:py-28">
            <h2 className="[font-family:var(--font-serif-site)] max-w-2xl text-4xl font-semibold leading-tight">
              Do chão da fábrica ao documento assinado
            </h2>
            <ol className="mt-14 grid gap-10 md:grid-cols-2 lg:grid-cols-4 lg:gap-8">
              {ETAPAS.map((e, i) => (
                <li key={e.titulo} className="relative">
                  <span
                    className="flex size-11 items-center justify-center rounded-full bg-[var(--site-ink)] [font-family:var(--font-serif-site)] text-lg font-semibold text-white"
                    aria-hidden
                  >
                    {i + 1}
                  </span>
                  {i < ETAPAS.length - 1 && (
                    <span className="absolute left-14 right-0 top-[22px] hidden h-px bg-[var(--site-line)] lg:block" aria-hidden />
                  )}
                  <h3 className="mt-5 text-lg font-semibold">{e.titulo}</h3>
                  <p className="mt-2 leading-relaxed text-[var(--site-steel)]">{e.texto}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* eSocial */}
        <section id="esocial" className="scroll-mt-16 bg-[var(--site-ink)] text-white">
          <div className="mx-auto max-w-6xl px-5 py-20 md:px-8 lg:py-28">
            <div className="grid gap-10 lg:grid-cols-[1fr_1fr] lg:items-end">
              <h2 className="[font-family:var(--font-serif-site)] text-4xl font-semibold leading-tight sm:text-[2.6rem]">
                Os eventos de SST do eSocial, enviados por quem fez o laudo.
              </h2>
              <p className="max-w-lg leading-relaxed text-[var(--site-mist)]">
                Quando a mesma equipe que avalia os riscos também transmite os eventos, o que vai para o governo bate
                com o LTCAT e o PGR. Pela área do cliente, sua empresa acompanha os envios.
              </p>
            </div>

            <ul className="mt-14 grid gap-px overflow-hidden rounded-xl bg-white/10 md:grid-cols-3">
              {EVENTOS.map((e) => (
                <li key={e.codigo} className="bg-[var(--site-ink)] p-7 md:p-8">
                  <p className="[font-family:var(--font-serif-site)] text-5xl font-semibold text-[var(--site-orange)]">
                    {e.codigo}
                  </p>
                  <h3 className="mt-5 text-lg font-semibold">{e.nome}</h3>
                  <p className="mt-2 leading-relaxed text-[var(--site-mist)]">{e.texto}</p>
                </li>
              ))}
            </ul>

            <div className="mt-10 flex flex-col gap-3 sm:flex-row">
              <Link
                href="/ver-solucao"
                className="rounded-md bg-white px-6 py-3.5 text-center font-semibold text-[var(--site-ink)] hover:bg-[var(--site-paper)] transition-colors"
              >
                Conhecer a plataforma
              </Link>
              <Link
                href="/login"
                className="rounded-md border border-white/25 px-6 py-3.5 text-center font-medium text-white hover:border-white/60 transition-colors"
              >
                Entrar na área do cliente
              </Link>
            </div>
          </div>
        </section>

        {/* Responsável técnico */}
        <section aria-labelledby="responsavel" className="bg-white">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-20 md:grid-cols-[auto_1fr] md:gap-14 md:px-8 lg:py-28">
            <div className="flex size-36 items-center justify-center rounded-full bg-[var(--site-ink)] md:size-44">
              <Image
                src="/logo/simbolo-branco-laranja.png"
                alt=""
                width={120}
                height={120}
                className="size-24 md:size-28"
              />
            </div>
            <figure>
              <blockquote className="[font-family:var(--font-serif-site)] max-w-3xl text-2xl leading-snug sm:text-[1.9rem]">
                “Nosso compromisso vai além de entregar documentos. É garantir que cada trabalhador volte para casa com
                saúde, enquanto a empresa cresce com segurança jurídica e operacional.”
              </blockquote>
              <figcaption className="mt-6">
                <p id="responsavel" className="font-semibold">Eng. Ronaldo Bezerra</p>
                <p className="text-[var(--site-steel)]">Engenheiro de segurança do trabalho e responsável técnico</p>
              </figcaption>
            </figure>
          </div>
        </section>

        {/* Contato */}
        <section id="contato" className="scroll-mt-16 border-t border-[var(--site-line)] bg-[var(--site-paper)]">
          <div className="mx-auto grid max-w-6xl gap-12 px-5 py-20 md:px-8 lg:grid-cols-[1.2fr_1fr] lg:py-28">
            <div>
              <h2 className="[font-family:var(--font-serif-site)] text-4xl font-semibold leading-tight sm:text-5xl">
                Fale com a engenharia.
              </h2>
              <p className="mt-5 max-w-md text-lg leading-relaxed text-[var(--site-steel)]">
                Conte o ramo da empresa, o número de funcionários e o que precisa. Um engenheiro responde e, se for o
                caso, já agenda a visita técnica.
              </p>
              <a
                href={WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-8 inline-block rounded-md bg-[var(--site-orange)] px-7 py-4 text-lg font-semibold text-[var(--site-ink)] hover:bg-[#ff7d38] transition-colors"
              >
                Falar no WhatsApp
              </a>
            </div>

            <dl className="grid content-start gap-7 text-lg">
              <div>
                <dt className="text-sm text-[var(--site-steel)]">WhatsApp e telefone</dt>
                <dd className="mt-1">
                  <a href="tel:+5579999161630" className="font-medium underline-offset-4 hover:underline">{TELEFONE}</a>
                </dd>
              </div>
              <div>
                <dt className="text-sm text-[var(--site-steel)]">E-mail</dt>
                <dd className="mt-1">
                  <a href={`mailto:${EMAIL}`} className="font-medium underline-offset-4 hover:underline">{EMAIL}</a>
                </dd>
              </div>
              <div>
                <dt className="text-sm text-[var(--site-steel)]">Instagram</dt>
                <dd className="mt-1">
                  <a
                    href={`https://instagram.com/${INSTAGRAM}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium underline-offset-4 hover:underline"
                  >
                    @{INSTAGRAM}
                  </a>
                </dd>
              </div>
              <div>
                <dt className="text-sm text-[var(--site-steel)]">Endereço</dt>
                <dd className="mt-1 font-medium">Aracaju, Sergipe</dd>
              </div>
            </dl>
          </div>
        </section>
      </main>

      <footer className="bg-[var(--site-ink)] text-[var(--site-mist)]">
        <div className="mx-auto flex max-w-6xl flex-col gap-8 px-5 py-12 md:flex-row md:items-end md:justify-between md:px-8">
          <div>
            <Image src="/logo/LogoBrancaCurta.PNG" alt="MASTPROD" width={160} height={37} className="h-8 w-auto" />
            <p className="mt-4 text-sm">MASTPROD SST &amp; Produção Ltda. CNPJ 48.318.226/0001-61</p>
          </div>
          <div className="flex flex-col gap-2 text-sm md:items-end">
            <Link href="/login" className="hover:text-white transition-colors">Área do cliente</Link>
            <p>© {new Date().getFullYear()} MASTPROD. Todos os direitos reservados.</p>
          </div>
        </div>
      </footer>
    </div>
  )
}
