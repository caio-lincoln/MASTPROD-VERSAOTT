// Planta esquemática com o mapa de riscos da NR-5: cada círculo é um risco, a cor diz o grupo
// e o tamanho diz a intensidade (pequeno, médio, grande), como no mapa afixado nas empresas.

export const GRUPOS = [
  { nome: "Físico", cor: "#3faa5f" },
  { nome: "Químico", cor: "#e5484d" },
  { nome: "Biológico", cor: "#b5835a" },
  { nome: "Ergonômico", cor: "#f2c94c" },
  { nome: "Acidente", cor: "#3f8ede" },
] as const

const RAIO = { pequeno: 13, medio: 21, grande: 31 }

const RISCOS: { x: number; y: number; grupo: number; tamanho: keyof typeof RAIO; titulo: string }[] = [
  { x: 150, y: 120, grupo: 0, tamanho: "grande", titulo: "Ruído das máquinas" },
  { x: 222, y: 178, grupo: 4, tamanho: "medio", titulo: "Partes móveis sem proteção" },
  { x: 92, y: 205, grupo: 3, tamanho: "pequeno", titulo: "Postura em pé prolongada" },
  { x: 388, y: 96, grupo: 1, tamanho: "medio", titulo: "Solventes armazenados" },
  { x: 430, y: 148, grupo: 4, tamanho: "pequeno", titulo: "Empilhamento alto" },
  { x: 372, y: 282, grupo: 3, tamanho: "pequeno", titulo: "Mobiliário inadequado" },
  { x: 128, y: 300, grupo: 2, tamanho: "pequeno", titulo: "Resíduos orgânicos" },
]

export function RiskMap() {
  const linha = "rgba(169,179,187,.55)"
  return (
    <figure className="w-full">
      <svg
        viewBox="0 0 520 380"
        className="w-full h-auto"
        role="img"
        aria-labelledby="mapa-titulo"
      >
        <title id="mapa-titulo">
          Exemplo de mapa de riscos: planta de uma pequena indústria com círculos coloridos marcando riscos físicos,
          químicos, biológicos, ergonômicos e de acidente em cada setor.
        </title>

        {/* Paredes */}
        <g fill="none" stroke={linha} strokeWidth="2" strokeLinecap="round">
          <path className="site-plan-line" d="M20 20 H500 V360 H20 Z" />
          <path className="site-plan-line" d="M300 20 V120 M300 160 V230 H500" style={{ animationDelay: ".2s" }} />
          <path className="site-plan-line" d="M20 250 H190 M230 250 H300 V360 M300 230 V250" style={{ animationDelay: ".35s" }} />
        </g>

        {/* Máquinas e mobiliário, só como referência */}
        <g fill="none" stroke="rgba(169,179,187,.28)" strokeWidth="1.5">
          <rect className="site-plan-line" x="60" y="60" width="70" height="40" rx="3" style={{ animationDelay: ".5s" }} />
          <rect className="site-plan-line" x="180" y="60" width="80" height="40" rx="3" style={{ animationDelay: ".55s" }} />
          <rect className="site-plan-line" x="150" y="150" width="50" height="60" rx="3" style={{ animationDelay: ".6s" }} />
          <path className="site-plan-line" d="M330 50 H480 M330 80 H480 M330 110 H480" style={{ animationDelay: ".65s" }} />
          <rect className="site-plan-line" x="340" y="262" width="60" height="34" rx="3" style={{ animationDelay: ".7s" }} />
          <rect className="site-plan-line" x="420" y="262" width="60" height="34" rx="3" style={{ animationDelay: ".75s" }} />
          <rect className="site-plan-line" x="60" y="285" width="120" height="40" rx="3" style={{ animationDelay: ".8s" }} />
        </g>

        <g fill="#a9b3bb" fontSize="14" fontFamily="var(--font-plex)" letterSpacing=".02em">
          <text x="34" y="240">Produção</text>
          <text x="314" y="216">Almoxarifado</text>
          <text x="314" y="346">Escritório</text>
          <text x="34" y="346">Refeitório</text>
        </g>

        {RISCOS.map((r, i) => (
          <g key={r.titulo} className="site-risk" style={{ ["--i" as string]: i }}>
            <title>{`${GRUPOS[r.grupo].nome}: ${r.titulo}`}</title>
            <circle cx={r.x} cy={r.y} r={RAIO[r.tamanho]} fill={GRUPOS[r.grupo].cor} fillOpacity=".88" />
            <circle cx={r.x} cy={r.y} r={RAIO[r.tamanho]} fill="none" stroke="#1c252c" strokeWidth="2" />
          </g>
        ))}
      </svg>

      <figcaption className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-[var(--site-mist)]">
        {GRUPOS.map((g) => (
          <span key={g.nome} className="inline-flex items-center gap-2">
            <span className="size-3 rounded-full" style={{ background: g.cor }} aria-hidden />
            {g.nome}
          </span>
        ))}
      </figcaption>
    </figure>
  )
}
