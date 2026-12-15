import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useEffect, useRef } from 'react'
import { liberarSom, tocarAlerta } from '../lib/som'
import { Fumaca, type FumacaHandle } from './Fumaca'
import { CHAMINE, Marca } from './Marca'
import { IconeMic } from './Recorder'
import { ultimaSubAba } from './SubAbasServicos'
import { useTemEstoque } from '../hooks/useTemEstoque'

// ícones de traço, na cor do texto da aba (combinam com a marca, ao contrário dos emojis)
const tracos = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true }
const IconeVisaoGeral = () => (
  <svg {...tracos}>
    <rect x="3.5" y="3.5" width="7.5" height="9" rx="2" />
    <rect x="13" y="3.5" width="7.5" height="5.5" rx="2" />
    <rect x="13" y="11" width="7.5" height="9.5" rx="2" />
    <rect x="3.5" y="14.5" width="7.5" height="6" rx="2" />
  </svg>
)
const IconeCalendario = () => (
  <svg {...tracos}>
    <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
    <path d="M3.5 9.5h17M8 3v4M16 3v4M8 13h.01M12 13h.01M16 13h.01M8 16.5h.01M12 16.5h.01" />
  </svg>
)
const IconeApartamentos = () => (
  <svg {...tracos}>
    <path d="M4.5 20.5V6l7.5-2.5L19.5 6v14.5M3 20.5h18M10 20.5v-3.5h4v3.5" />
    <path d="M8.5 9h.01M12 9h.01M15.5 9h.01M8.5 12.5h.01M12 12.5h.01M15.5 12.5h.01" strokeWidth={2.4} />
  </svg>
)
const IconeEstoque = () => (
  <svg {...tracos}>
    <path d="M12 3.5 20 7.5v9L12 20.5 4 16.5v-9L12 3.5Z" />
    <path d="M4 7.5 12 11.5l8-4M12 11.5v9M8 5.5l8 4" />
  </svg>
)
const IconeVistoria = () => (
  <svg {...tracos}>
    <rect x="5" y="4" width="14" height="17" rx="2.5" />
    <path d="M9 4V3h6v1M8.5 10.5l1.5 1.5 3-3M8.5 16h7" />
  </svg>
)

export function Layout() {
  const icone = useRef<SVGSVGElement>(null)
  const fumaca = useRef<FumacaHandle>(null)
  const temEstoque = useTemEstoque()
  const { pathname, hash } = useLocation()
  // Visão geral também abrange Ajustes (saiu da barra); Vistoria/OS cobre as duas listas
  const geral = pathname === '/' || pathname.startsWith('/ajustes')
  const imoveis = pathname.startsWith('/apartamentos') || pathname.startsWith('/contratos')
  const servicos = pathname.startsWith('/vistorias') || pathname.startsWith('/os')

  // cada tela abre no topo (sem isso herdava a rolagem da anterior); #âncora fica com a própria tela
  useEffect(() => {
    if (!hash) window.scrollTo(0, 0)
  }, [pathname, hash])

  useEffect(() => {
    const aoMensagem = (e: MessageEvent) => {
      if ((e.data as { tipo?: string })?.tipo === 'lembrete') tocarAlerta()
    }
    navigator.serviceWorker?.addEventListener('message', aoMensagem)
    window.addEventListener('pointerdown', liberarSom, { once: true })
    return () => {
      navigator.serviceWorker?.removeEventListener('message', aoMensagem)
      window.removeEventListener('pointerdown', liberarSom)
    }
  }, [])

  return (
    <div className="app">
      <header className="topo" onClick={() => fumaca.current?.rajada(10)}>
        <Fumaca ref={fumaca} fonte={icone} ponto={CHAMINE} taxa={4.5} aneis={0.35} vento={46} escala={0.75} subida={0.22} />
        <Marca refIcone={icone} />
      </header>
      <main className="app__conteudo">
        <Outlet />
      </main>
      <nav className="tabbar">
        <NavLink to="/" end className={() => (geral ? 'active' : '')}>
          <span>
            <IconeVisaoGeral />
          </span>
          Visão geral
        </NavLink>
        <NavLink to="/calendario">
          <span>
            <IconeCalendario />
          </span>
          Calendário
        </NavLink>
        <NavLink to="/gravar" className="tabbar__gravar">
          <span>
            <IconeMic tamanho={22} />
          </span>
          Gravar
        </NavLink>
        <NavLink to="/apartamentos" className={() => (imoveis ? 'active' : '')}>
          <span>
            <IconeApartamentos />
          </span>
          Imóveis
        </NavLink>
        <NavLink to={ultimaSubAba()} className={() => (servicos ? 'active' : '')}>
          <span>
            <IconeVistoria />
          </span>
          Vistoria/OS
        </NavLink>
        {temEstoque && (
          <NavLink to="/estoque">
            <span>
              <IconeEstoque />
            </span>
            Estoque
          </NavLink>
        )}
      </nav>
    </div>
  )
}
