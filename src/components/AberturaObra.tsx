import { useEffect, useRef, useState } from 'react'

/**
 * Abertura do app (antes do login): a logo da Feitosa sendo construída como uma
 * mini obra — fundo de planta baixa, guindaste, as lajes do prédio descendo no cabo
 * uma a uma (de baixo para cima), o telhado por último, poeira a cada assentamento,
 * depois o nome. Barra de carregamento com as etapas da obra.
 *
 * Só termina quando `pronto` (a sessão já foi conferida) E a animação acabou.
 * Tocar pula. Com "reduzir movimento" no aparelho, vira uma versão rápida e parada.
 */

const DURACAO = 4000 // ms da obra completa
const DURACAO_CURTA = 700 // com "reduzir movimento"
const SAIDA = 450 // ms do esmaecer antes de abrir o login

const ETAPAS: [number, string][] = [
  [0, 'Preparando o terreno…'],
  [0.08, 'Fundação…'],
  [0.3, 'Levantando a estrutura…'],
  [0.55, 'Cobertura…'],
  [0.72, 'Acabamento…'],
  [0.95, 'Pronto!'],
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
      // sem a sessão conferida, a barra espera em 92%
      const p = prontoRef.current ? alvo : Math.min(alvo, 0.92)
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

  const etapa = [...ETAPAS].reverse().find(([de]) => progresso >= de)?.[1] ?? ''

  return (
    <div
      className={`obra ${pulou ? 'obra--pulou' : ''} ${saindo ? 'obra--saindo' : ''}`}
      role="progressbar"
      aria-label="Carregando o app"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progresso * 100)}
      onClick={() => setPulou(true)}
    >
      <div className="obra__planta" aria-hidden="true" />
      <svg className="obra__cena" viewBox="0 0 360 330" aria-hidden="true">
        <defs>
          <linearGradient id="obra-laje" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="1" stopColor="#d5dbe4" />
          </linearGradient>
          <clipPath id="obra-abaixo-da-lanca">
            <rect x="-36" y="-25" width="360" height="300" />
          </clipPath>
        </defs>

        {/* guindaste */}
        <g className="obra__guindaste" stroke="#f2a21e" strokeWidth="2.2" fill="none" strokeLinecap="round">
          <path d="M318 296V28M330 296V28" />
          <path d="M318 40l12 14M330 54l-12 14M318 68l12 14M330 82l-12 14M318 96l12 14M330 110l-12 14M318 124l12 14M330 138l-12 14M318 152l12 14M330 166l-12 14M318 180l12 14M330 194l-12 14M318 208l12 14M330 222l-12 14M318 236l12 14M330 250l-12 14M318 264l12 14" strokeWidth="1.2" />
          <path d="M96 30H350M96 36H350" />
          <path d="M110 30l8 6M126 30l8 6M142 30l8 6M158 30l8 6M174 30l8 6M190 30l8 6M206 30l8 6M222 30l8 6M238 30l8 6M254 30l8 6M270 30l8 6M286 30l8 6M302 30l8 6" strokeWidth="1" />
          <path d="M324 28L324 12M324 12L120 30M324 12L350 30" strokeWidth="1.2" />
          <rect x="338" y="36" width="14" height="10" fill="#f2a21e" stroke="none" />
          <rect x="158" y="36" width="14" height="6" rx="1" fill="#f2a21e" stroke="none" />
          <path d="M306 296h36" strokeWidth="3" />
        </g>

        {/* chão */}
        <path className="obra__chao" d="M8 296H352" />

        {/* a logo, peça por peça (de baixo para cima); cada uma desce presa ao cabo.
            O recorte (coordenadas deste grupo) esconde o cabo acima da lança do guindaste. */}
        <g transform="translate(36 61)" clipPath="url(#obra-abaixo-da-lanca)">
          {[
            { cls: 'p1', forma: <rect x="0" y="197" width="235" height="38" />, cabo: 197 },
            { cls: 'p2', forma: <rect x="0" y="147" width="265" height="38" />, cabo: 147 },
            { cls: 'p3', forma: <rect x="0" y="100" width="235" height="35" />, cabo: 100 },
            { cls: 'p4', forma: <polygon points="0,57 170,0 265,45 265,88 0,88" />, cabo: 6 },
          ].map(({ cls, forma, cabo }) => (
            <g key={cls} className={`obra__peca obra__peca--${cls}`}>
              <line className="obra__cabo" x1="129" x2="129" y1={cabo} y2={cabo - 420} />
              <path className="obra__gancho" d={`M124 ${cabo - 2}h10`} />
              <g fill="url(#obra-laje)">{forma}</g>
            </g>
          ))}
          {/* poeira de cada assentamento */}
          {[235, 185, 135, 88].map((y, i) => (
            <g key={y} className={`obra__poeira obra__poeira--${i + 1}`}>
              <ellipse cx="20" cy={y} rx="22" ry="7" />
              <ellipse cx="240" cy={y} rx="24" ry="7" />
            </g>
          ))}
        </g>
      </svg>

      <div className="obra__nome" aria-hidden="true">
        <span className="obra__nome-feitosa">FEITOSA</span>
        <span className="obra__nome-sub">PARTICIPAÇÕES IMOBILIÁRIAS</span>
      </div>

      <div className="obra__carga">
        <div className="obra__barra" aria-hidden="true">
          <i style={{ transform: `scaleX(${progresso})` }} />
        </div>
        <p className="obra__etapa">
          <span>{etapa}</span>
          <span>{Math.round(progresso * 100)}%</span>
        </p>
        {!pulou && !reduzido.current && <p className="obra__dica">Toque para pular</p>}
      </div>
    </div>
  )
}
