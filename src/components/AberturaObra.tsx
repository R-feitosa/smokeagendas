import { useEffect, useRef, useState } from 'react'

/**
 * Abertura do app (antes do login): a logo da Feitosa sendo construída como uma
 * mini obra.
 *   cenário: céu de entardecer com estrelas, cidade ao fundo, terreno com cones e areia;
 *   1) a planta do prédio é riscada no chão (traço de projeto) e sobem os andaimes;
 *   2) o guindaste (luz vermelha no topo) desce as lajes no cabo, de baixo para cima,
 *      com um leve balanço, e o telhado por último; poeira a cada assentamento;
 *   3) andaimes e guindaste saem, um brilho percorre a logo, halo dourado e o nome.
 * Carregamento: as 4 etapas da obra com ícone e marcação, porcentagem e barra.
 *
 * Só termina quando `pronto` (sessão conferida) E a animação acabou. Tocar pula.
 * Com "reduzir movimento" no aparelho, vira uma versão rápida e parada.
 */

const DURACAO = 4900 // ms da obra completa
const DURACAO_CURTA = 700 // com "reduzir movimento"
const SAIDA = 450 // ms do esmaecer antes de abrir o login

const FRASES: [number, string][] = [
  [0, 'Preparando o terreno…'],
  [0.2, 'Fundação…'],
  [0.37, 'Levantando a estrutura…'],
  [0.63, 'Cobertura…'],
  [0.77, 'Acabamento…'],
  [0.97, 'Pronto!'],
]

const tracos = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true }
const ETAPAS = [
  { nome: 'Fundação', de: 0.2, ate: 0.37, icone: <svg {...tracos}><path d="M3 20h18M5 20v-4h14v4M8 16v-3h8v3" /></svg> },
  { nome: 'Estrutura', de: 0.37, ate: 0.63, icone: <svg {...tracos}><path d="M5 21V7h14v14M5 11h14M5 15h14M9 7v14M15 7v14" /></svg> },
  { nome: 'Cobertura', de: 0.63, ate: 0.77, icone: <svg {...tracos}><path d="M3 11 12 4l9 7M6 10v10h12V10" /></svg> },
  { nome: 'Acabamento', de: 0.77, ate: 0.97, icone: <svg {...tracos}><path d="m12 3 1.8 4.6L18 9l-4.2 1.4L12 15l-1.8-4.6L6 9l4.2-1.4Z" /><path d="M18 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8Z" /></svg> },
]

// estrelas fixas (mesmas posições sempre)
const ESTRELAS = Array.from({ length: 34 }, (_, i) => ({
  x: (i * 97 + 23) % 360,
  y: ((i * 53 + 11) % 150) + 4,
  r: i % 5 === 0 ? 1.4 : 0.8,
  atraso: (i * 0.37) % 3,
}))

// silhueta da cidade ao fundo: [x, largura, altura]
const PREDIOS_FUNDO: [number, number, number][] = [
  [0, 26, 70], [24, 18, 46], [40, 30, 92], [68, 22, 58], [88, 34, 110], [120, 20, 64], [138, 28, 84],
  [164, 24, 52], [186, 36, 120], [220, 22, 70], [240, 30, 96], [268, 20, 56], [286, 34, 104], [318, 22, 66], [338, 22, 82],
]

type Props = { pronto: boolean; onFim: () => void }

export function AberturaObra({ pronto, onFim }: Props) {
  const reduzido = useRef(typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  const duracao = reduzido.current ? DURACAO_CURTA : DURACAO
  const [progresso, setProgresso] = useState(0)
  const [pulou, setPulou] = useState(false)
  const [saindo, setSaindo] = useState(false)
  const inicio = useRef(performance.now())
  const prontoRef = useRef(pronto)
  prontoRef.current = pronto
  const fim = useRef(onFim)
  fim.current = onFim

  useEffect(() => {
    let raf = 0
    let t: number | undefined
    const passo = () => {
      const decorrido = performance.now() - inicio.current
      const alvo = pulou ? 1 : Math.min(1, decorrido / duracao)
      const p = prontoRef.current ? alvo : Math.min(alvo, 0.92) // sem a sessão conferida, espera em 92%
      setProgresso(p)
      if (p >= 1) {
        setSaindo(true)
        t = window.setTimeout(() => fim.current(), reduzido.current ? 150 : SAIDA)
        return
      }
      raf = requestAnimationFrame(passo)
    }
    raf = requestAnimationFrame(passo)
    return () => {
      cancelAnimationFrame(raf)
      window.clearTimeout(t)
    }
  }, [duracao, pulou])

  const frase = [...FRASES].reverse().find(([de]) => progresso >= de)?.[1] ?? ''
  const pct = Math.round(progresso * 100)

  const logo = (
    <>
      <polygon points="0,57 170,0 265,45 265,88 0,88" />
      <rect x="0" y="100" width="235" height="35" />
      <rect x="0" y="147" width="265" height="38" />
      <rect x="0" y="197" width="235" height="38" />
    </>
  )

  return (
    <div
      className={`obra ${pulou ? 'obra--pulou' : ''} ${saindo ? 'obra--saindo' : ''}`}
      role="progressbar"
      aria-label="Carregando o app"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      onClick={() => setPulou(true)}
    >
      <div className="obra__planta" aria-hidden="true" />
      <svg className="obra__cena" viewBox="0 0 360 330" aria-hidden="true">
        <defs>
          <linearGradient id="obra-laje" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="1" stopColor="#d5dbe4" />
          </linearGradient>
          <linearGradient id="obra-terreno" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#0f1838" />
            <stop offset="1" stopColor="#0a1029" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="obra-brilho" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="#fff" stopOpacity="0" />
            <stop offset=".5" stopColor="#fff" stopOpacity=".95" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <radialGradient id="obra-halo">
            <stop offset="0" stopColor="#ffd27a" stopOpacity=".55" />
            <stop offset=".55" stopColor="#f2a21e" stopOpacity=".18" />
            <stop offset="1" stopColor="#f2a21e" stopOpacity="0" />
          </radialGradient>
          <clipPath id="obra-abaixo-da-lanca">
            {/* coordenadas do grupo da logo: esconde o cabo acima da lança */}
            <rect x="-36" y="-25" width="360" height="300" />
          </clipPath>
          <clipPath id="obra-forma-logo">{logo}</clipPath>
        </defs>

        {/* céu: estrelas piscando */}
        <g className="obra__estrelas">
          {ESTRELAS.map((e, i) => (
            <circle key={i} cx={e.x} cy={e.y} r={e.r} style={{ animationDelay: `${e.atraso}s` }} />
          ))}
        </g>

        {/* cidade ao fundo */}
        <g className="obra__cidade">
          {PREDIOS_FUNDO.map(([x, w, h], i) => (
            <g key={i}>
              <rect x={x} y={296 - h} width={w} height={h} />
              {Array.from({ length: Math.floor(h / 16) }, (_, j) =>
                (i + j) % 3 !== 0 ? <rect key={j} className="obra__janela" x={x + 5} y={296 - h + 8 + j * 16} width={w > 24 ? 4 : 3} height="4" /> : null,
              )}
            </g>
          ))}
        </g>

        {/* terreno */}
        <rect className="obra__terreno" x="0" y="296" width="360" height="34" fill="url(#obra-terreno)" />
        <path className="obra__chao" d="M0 296H360" />
        <g className="obra__canteiro">
          <path d="M6 296c6-14 22-16 34 0Z" className="obra__areia" />
          <path d="M50 296l5-14 5 14Z" className="obra__cone" />
          <path d="M52.5 289h5" className="obra__faixa" />
          <path d="M64 296l4-11 4 11Z" className="obra__cone" />
          <path d="M66 290.5h4" className="obra__faixa" />
        </g>

        {/* guindaste */}
        <g className="obra__guindaste">
          <g stroke="#f2a21e" strokeWidth="2.2" fill="none" strokeLinecap="round">
            <path d="M318 296V28M330 296V28" />
            <path d="M318 40l12 14M330 54l-12 14M318 68l12 14M330 82l-12 14M318 96l12 14M330 110l-12 14M318 124l12 14M330 138l-12 14M318 152l12 14M330 166l-12 14M318 180l12 14M330 194l-12 14M318 208l12 14M330 222l-12 14M318 236l12 14M330 250l-12 14M318 264l12 14" strokeWidth="1.2" />
            <path d="M96 30H350M96 36H350" />
            <path d="M110 30l8 6M126 30l8 6M142 30l8 6M158 30l8 6M174 30l8 6M190 30l8 6M206 30l8 6M222 30l8 6M238 30l8 6M254 30l8 6M270 30l8 6M286 30l8 6M302 30l8 6" strokeWidth="1" />
            <path d="M324 28L324 12M324 12L100 30M324 12L350 30" strokeWidth="1.2" />
            <path d="M304 296h40" strokeWidth="4" />
          </g>
          <rect x="338" y="37" width="16" height="12" rx="1.5" fill="#c77d0a" />
          <rect x="303" y="38" width="14" height="13" rx="2" fill="#f2a21e" />
          <rect x="305" y="40" width="10" height="6" rx="1" fill="#bfe4ff" opacity=".85" />
          <rect x="158" y="36" width="14" height="6" rx="1" fill="#f2a21e" />
          <circle className="obra__farol" cx="324" cy="10" r="2.6" />
        </g>

        <g transform="translate(36 61)">
          {/* halo dourado do prédio pronto */}
          <circle className="obra__halo" cx="132" cy="125" r="175" fill="url(#obra-halo)" />

          {/* 1) planta riscada (traço de projeto) */}
          <g className="obra__risco" fill="none" stroke="#9ec9ff" strokeWidth="1.4">
            <polygon points="0,57 170,0 265,45 265,88 0,88" pathLength={1} />
            <rect x="0" y="100" width="235" height="35" pathLength={1} />
            <rect x="0" y="147" width="265" height="38" pathLength={1} />
            <rect x="0" y="197" width="235" height="38" pathLength={1} />
          </g>

          {/* andaimes */}
          <g className="obra__andaime" stroke="rgba(255,255,255,.42)" strokeWidth="1.1" fill="none">
            <path d="M-12 235V40M-4 235V40M273 235V30M281 235V30" />
            <path d="M-12 210h-0M-12 160h8M-12 110h8M-12 60h8M273 210h8M273 160h8M273 110h8M273 60h8" />
            <path d="M-12 235l8-25M-4 210l-8-25M-12 185l8-25M-4 160l-8-25M-12 135l8-25M-4 110l-8-25M273 235l8-25M281 210l-8-25M273 185l8-25M281 160l-8-25M273 135l8-25M281 110l-8-25" strokeWidth=".7" />
          </g>

          {/* 2) as peças descem no cabo (de baixo para cima) */}
          <g clipPath="url(#obra-abaixo-da-lanca)">
            {[
              { cls: 'p1', forma: <rect x="0" y="197" width="235" height="38" />, cabo: 197 },
              { cls: 'p2', forma: <rect x="0" y="147" width="265" height="38" />, cabo: 147 },
              { cls: 'p3', forma: <rect x="0" y="100" width="235" height="35" />, cabo: 100 },
              { cls: 'p4', forma: <polygon points="0,57 170,0 265,45 265,88 0,88" />, cabo: 6 },
            ].map(({ cls, forma, cabo }) => (
              <g key={cls} className={`obra__peca obra__peca--${cls}`}>
                <line className="obra__cabo" x1="129" x2="129" y1={cabo} y2={cabo - 420} />
                <path className="obra__gancho" d={`M123 ${cabo - 3}h12M129 ${cabo - 3}v3`} />
                <g fill="url(#obra-laje)">{forma}</g>
              </g>
            ))}
          </g>

          {/* poeira de cada assentamento */}
          {[235, 185, 135, 88].map((y, i) => (
            <g key={y} className={`obra__poeira obra__poeira--${i + 1}`}>
              <ellipse cx="14" cy={y} rx="24" ry="7" />
              <ellipse cx="248" cy={y} rx="26" ry="7" />
            </g>
          ))}

          {/* 3) brilho percorrendo a logo pronta */}
          <g clipPath="url(#obra-forma-logo)">
            <rect className="obra__reflexo" x="-140" y="-20" width="90" height="280" fill="url(#obra-brilho)" transform="skewX(-18)" />
          </g>

          {/* faíscas */}
          {[
            [170, -6, 1],
            [268, 40, 0.8],
            [-6, 60, 0.7],
            [240, 238, 0.6],
          ].map(([x, y, s], i) => (
            <path
              key={i}
              className={`obra__faisca obra__faisca--${i + 1}`}
              d="M0-9 2-2 9 0 2 2 0 9-2 2-9 0-2-2Z"
              transform={`translate(${x} ${y}) scale(${s})`}
            />
          ))}
        </g>
      </svg>

      <div className="obra__nome" aria-hidden="true">
        <span className="obra__nome-feitosa">FEITOSA</span>
        <span className="obra__nome-sub">PARTICIPAÇÕES IMOBILIÁRIAS</span>
      </div>

      <div className="obra__carga">
        <ol className="obra__etapas" aria-hidden="true">
          {ETAPAS.map((e) => {
            const estado = progresso >= e.ate ? 'feita' : progresso >= e.de ? 'ativa' : 'espera'
            return (
              <li key={e.nome} className={`obra__etapa-item obra__etapa-item--${estado}`}>
                <span className="obra__etapa-icone">{estado === 'feita' ? <svg {...tracos}><path d="m5 12.5 4.5 4.5L19 7.5" /></svg> : e.icone}</span>
                <span className="obra__etapa-nome">{e.nome}</span>
              </li>
            )
          })}
        </ol>
        <div className="obra__barra" aria-hidden="true">
          <i style={{ transform: `scaleX(${progresso})` }} />
        </div>
        <p className="obra__linha">
          <span className="obra__frase">{frase}</span>
          <span className="obra__pct">{pct}%</span>
        </p>
        {!pulou && !reduzido.current && <p className="obra__dica">Toque para pular</p>}
      </div>
    </div>
  )
}
