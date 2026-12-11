import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { EventCard } from '../components/EventCard'
import { FiltroDono } from '../components/FiltroDono'
import { FiltroTipo, useFiltroTipo } from '../components/FiltroTipo'
import { NovoEvento } from '../components/NovoEvento'
import { aplicarFiltroTipo, idsEmConflito } from '../lib/auditorio'
import { useEquipe, useFiltroDono } from '../lib/equipe'
import { concluirEvento, excluirEvento, listarEventos, listarPrevistas } from '../lib/api'
import {
  chaveDia,
  dataPorExtenso,
  gradeDoMes,
  inicioDaSemana,
  inicioDoDia,
  mesmoDia,
  rotuloDia,
  rotuloMes,
  rotuloSemana,
  somarDias,
  somarMeses,
} from '../lib/datas'
import type { Evento } from '../lib/types'

type Modo = 'dia' | 'semana' | 'mes'
const MODOS: [Modo, string][] = [
  ['dia', 'Dia'],
  ['semana', 'Semana'],
  ['mes', 'Mês'],
]
const DIAS_DA_SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']
const CHAVE_MODO = 'agenda.calendario.modo'

function modoSalvo(): Modo {
  try {
    const m = localStorage.getItem(CHAVE_MODO)
    return m === 'dia' || m === 'semana' || m === 'mes' ? m : 'mes'
  } catch {
    return 'mes'
  }
}

export function Calendario() {
  const [modo, setModoState] = useState<Modo>(modoSalvo)
  const [params, setParams] = useSearchParams()
  // vindo do card do auditório: ?tipo=auditorio&dia=<ISO> abre o dia do evento já filtrado
  const [dia, setDia] = useState(() => {
    const d = params.get('dia') ? new Date(params.get('dia')!) : null
    return d && !Number.isNaN(d.getTime()) ? inicioDoDia(d) : inicioDoDia()
  }) // dia selecionado; define o período visível
  const [eventos, setEventos] = useState<Evento[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  const equipe = useEquipe()
  const { filtro, setFiltro, aplicar } = useFiltroDono()
  const { filtro: filtroTipo, setFiltro: setFiltroTipo } = useFiltroTipo()
  const [novo, setNovo] = useState(false)

  useEffect(() => {
    if (params.get('tipo') === 'auditorio') setFiltroTipo('auditorio')
    if (params.has('tipo') || params.has('dia')) setParams({}, { replace: true })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  function setModo(m: Modo) {
    setModoState(m)
    try {
      localStorage.setItem(CHAVE_MODO, m)
    } catch {
      /* sem armazenamento: só não lembra a escolha */
    }
  }

  const grade = useMemo(() => gradeDoMes(dia), [dia])

  // período carregado do servidor = o que está visível na tela
  const [de, ate] = useMemo((): [Date, Date] => {
    if (modo === 'dia') return [dia, somarDias(dia, 1)]
    if (modo === 'semana') {
      const ini = inicioDaSemana(dia)
      return [ini, somarDias(ini, 7)]
    }
    return [grade[0], somarDias(grade[grade.length - 1], 1)]
  }, [modo, dia, grade])

  const carregar = useCallback(async () => {
    try {
      const [gravados, previstos] = await Promise.all([listarEventos(de, ate), listarPrevistas(de, ate)])
      setEventos([...gravados, ...previstos].sort((a, b) => a.inicio.localeCompare(b.inicio)))
      setErro(null)
    } catch {
      setErro('Não foi possível carregar a agenda')
    } finally {
      setCarregando(false)
    }
  }, [de, ate])

  useEffect(() => {
    carregar()
  }, [carregar])

  const visiveis = useMemo(() => aplicarFiltroTipo(aplicar(eventos), filtroTipo), [eventos, filtro, filtroTipo]) // eslint-disable-line react-hooks/exhaustive-deps
  // choque olha todos os eventos do auditório carregados, não só os do filtro
  const emChoque = useMemo(() => idsEmConflito(eventos), [eventos])
  const porDia = useMemo(() => {
    const mapa = new Map<string, Evento[]>()
    for (const e of visiveis) {
      const k = chaveDia(new Date(e.inicio))
      mapa.set(k, [...(mapa.get(k) ?? []), e])
    }
    return mapa
  }, [visiveis])
  const doDia = (d: Date) => porDia.get(chaveDia(d)) ?? []

  function navegar(sentido: 1 | -1) {
    if (modo === 'dia') setDia((d) => somarDias(d, sentido))
    else if (modo === 'semana') setDia((d) => somarDias(d, 7 * sentido))
    else setDia((d) => somarMeses(d, sentido))
  }

  const hoje = inicioDoDia()
  const noPeriodoAtual =
    modo === 'dia'
      ? mesmoDia(dia, hoje)
      : modo === 'semana'
        ? mesmoDia(inicioDaSemana(dia), inicioDaSemana(hoje))
        : dia.getMonth() === hoje.getMonth() && dia.getFullYear() === hoje.getFullYear()
  const titulo = modo === 'dia' ? dataPorExtenso(dia) : modo === 'semana' ? rotuloSemana(dia) : rotuloMes(dia)

  const vazio = (quando: string) =>
    filtroTipo === 'auditorio' ? `Nenhum evento no auditório ${quando}.` : `Nada marcado ${quando}.`

  const lista = (evs: Evento[]) => (
    <ul className="lista">
      {evs.map((e) => (
        <EventCard
          key={e.id}
          evento={e}
          emConflito={emChoque.has(e.id)}
          onConcluir={async (id) => {
            await concluirEvento(id)
            carregar()
          }}
          onExcluir={async (id) => {
            await excluirEvento(id)
            carregar()
          }}
          onEditado={carregar}
        />
      ))}
    </ul>
  )

  // um ponto por compromisso (até 3); repetição prevista = ponto vazado
  const pontos = (evs: Evento[]) =>
    evs.length > 0 && (
      <span className="cal__pontos" aria-hidden="true">
        {evs.slice(0, 3).map((e) => (
          <i key={e.id} className={[e.prevista && 'prev', e.tipo === 'auditorio' && 'aud', emChoque.has(e.id) && 'choque'].filter(Boolean).join(' ') || undefined} />
        ))}
        {evs.length > 3 && <b>+</b>}
      </span>
    )

  return (
    <section>
      <div className="cal__topo">
        <h2>Calendário</h2>
        <button type="button" className="btn cal__novo" onClick={() => setNovo(true)} aria-label="Adicionar compromisso à mão">
          <span aria-hidden="true">+</span> Novo
        </button>
      </div>
      {novo && (
        <NovoEvento
          dia={dia}
          tipo={filtroTipo === 'auditorio' ? 'auditorio' : 'compromisso'}
          onCriado={carregar}
          onFechar={() => setNovo(false)}
        />
      )}

      <div className="segmentado" role="group" aria-label="Período">
        {MODOS.map(([m, rotulo]) => (
          <button key={m} type="button" aria-pressed={modo === m} onClick={() => setModo(m)}>
            {rotulo}
          </button>
        ))}
      </div>

      <FiltroTipo filtro={filtroTipo} onMudar={setFiltroTipo} />
      <FiltroDono filtro={filtro} onMudar={setFiltro} equipe={equipe} />

      <div className="cal__nav">
        <button type="button" className="cal__seta" onClick={() => navegar(-1)} aria-label="Período anterior">
          ‹
        </button>
        <strong className="cal__titulo">{titulo}</strong>
        <button type="button" className="cal__seta" onClick={() => navegar(1)} aria-label="Próximo período">
          ›
        </button>
        {!noPeriodoAtual && (
          <button type="button" className="btn btn--sec cal__hoje" onClick={() => setDia(inicioDoDia())}>
            Hoje
          </button>
        )}
      </div>

      {erro && <p className="erro">{erro}</p>}
      {carregando && <p className="vazio">Carregando…</p>}

      {modo === 'mes' && (
        <>
          <div className="cal__grade" role="grid" aria-label={titulo}>
            {DIAS_DA_SEMANA.map((l, i) => (
              <span key={i} className="cal__semana-rotulo" aria-hidden="true">
                {l}
              </span>
            ))}
            {grade.map((d) => {
              const n = doDia(d).length
              const classes = [
                'cal__dia',
                d.getMonth() !== dia.getMonth() && 'cal__dia--fora',
                mesmoDia(d, hoje) && 'cal__dia--hoje',
                mesmoDia(d, dia) && 'cal__dia--sel',
              ]
              return (
                <button
                  key={chaveDia(d)}
                  type="button"
                  className={classes.filter(Boolean).join(' ')}
                  aria-pressed={mesmoDia(d, dia)}
                  aria-label={`${dataPorExtenso(d)}${n ? `, ${n} compromisso${n > 1 ? 's' : ''}` : ''}`}
                  onClick={() => setDia(d)}
                >
                  <span>{d.getDate()}</span>
                  {pontos(doDia(d))}
                </button>
              )
            })}
          </div>
          <h3>{rotuloDia(dia)}</h3>
          {doDia(dia).length ? lista(doDia(dia)) : !carregando && <p className="vazio">{vazio('neste dia')}</p>}
        </>
      )}

      {modo === 'semana' && (
        <>
          <div className="cal__faixa">
            {Array.from({ length: 7 }, (_, i) => somarDias(inicioDaSemana(dia), i)).map((d) => (
              <button
                key={chaveDia(d)}
                type="button"
                className={`cal__dia ${mesmoDia(d, hoje) ? 'cal__dia--hoje' : ''}`}
                aria-label={`Abrir ${dataPorExtenso(d)}`}
                onClick={() => {
                  setDia(d)
                  setModo('dia')
                }}
              >
                <small>{DIAS_DA_SEMANA[d.getDay()]}</small>
                <span>{d.getDate()}</span>
                {pontos(doDia(d))}
              </button>
            ))}
          </div>
          {!carregando && visiveis.length === 0 && <p className="vazio">{vazio('nesta semana')}</p>}
          {Array.from({ length: 7 }, (_, i) => somarDias(inicioDaSemana(dia), i))
            .filter((d) => doDia(d).length)
            .map((d) => (
              <div key={chaveDia(d)}>
                <h3>{rotuloDia(d)}</h3>
                {lista(doDia(d))}
              </div>
            ))}
        </>
      )}

      {modo === 'dia' && (
        <>
          {!carregando && visiveis.length === 0 && <p className="vazio">{vazio('neste dia')}</p>}
          {lista(doDia(dia))}
        </>
      )}
    </section>
  )
}
