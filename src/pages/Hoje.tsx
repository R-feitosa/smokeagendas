import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { EventCard } from '../components/EventCard'
import { FiltroDono } from '../components/FiltroDono'
import { IconeMic } from '../components/Recorder'
import { useEquipe, useFiltroDono } from '../lib/equipe'
import { useAcaoNotificacao } from '../hooks/useAcaoNotificacao'
import { concluirEvento, excluirEvento, listarEventos, listarPredios, listarProximosAuditorio, listarVistorias, meuNome } from '../lib/api'
import { conflitos, idsEmConflito, dataDoEvento, faixaHorario, quandoFalta, resumoAuditorio } from '../lib/auditorio'
import { brl, calcularIndicadores, listarOS } from '../lib/os'
import { resumir } from '../lib/apartamentos'
import { dataPorExtenso, hora, inicioDoDia, somarDias } from '../lib/datas'
import type { Evento, OrdemServico, Predio } from '../lib/types'

const tracos = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true }
const Icone = {
  agenda: (
    <svg {...tracos}>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
      <path d="M3.5 9.5h17M8 3v4M16 3v4M8.5 14.5l2.2 2.2 4.8-4.8" />
    </svg>
  ),
  relogio: (
    <svg {...tracos}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </svg>
  ),
  chave: (
    <svg {...tracos}>
      <circle cx="7.5" cy="15.5" r="4" />
      <path d="M10.4 12.6 20 3M16.5 6.5l3 3M13.5 9.5l2.2 2.2" />
    </svg>
  ),
  casa: (
    <svg {...tracos}>
      <path d="M4 11.5 12 5l8 6.5M6 10v9.5h12V10M10 19.5v-5h4v5" />
    </svg>
  ),
  calendario: (
    <svg {...tracos}>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
      <path d="M3.5 9.5h17M8 3v4M16 3v4M8 13h.01M12 13h.01M16 13h.01M8 16.5h.01M12 16.5h.01" />
    </svg>
  ),
  predio: (
    <svg {...tracos}>
      <path d="M4.5 20.5V6l7.5-2.5L19.5 6v14.5M3 20.5h18M10 20.5v-3.5h4v3.5" />
      <path d="M8.5 9h.01M12 9h.01M15.5 9h.01M8.5 12.5h.01M12 12.5h.01M15.5 12.5h.01" strokeWidth={2.4} />
    </svg>
  ),
  vistoria: (
    <svg {...tracos}>
      <rect x="5" y="4" width="14" height="17" rx="2.5" />
      <path d="M9 4V3h6v1M8.5 10.5l1.5 1.5 3-3M8.5 16h7" />
    </svg>
  ),
  ferramenta: (
    <svg {...tracos}>
      <path d="M14.5 6.5a4 4 0 0 0 5 5L12 19a2.1 2.1 0 0 1-3-3l7.5-7.5Z" />
      <path d="M14.5 6.5 17 4l3 3-2.5 2.5" />
    </svg>
  ),
  ok: (
    <svg {...tracos}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="m8.5 12.2 2.4 2.4 4.6-4.8" />
    </svg>
  ),
  mais: (
    <svg {...tracos}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  ),
  palco: (
    <svg {...tracos}>
      <path d="M3.5 20.5h17M5 20.5v-4h14v4M6 16.5c0-5 2.7-9 6-9s6 4 6 9" />
      <circle cx="12" cy="5" r="1.6" />
      <path d="M9.5 12.5h.01M12 11.5h.01M14.5 12.5h.01" strokeWidth={2.4} />
    </svg>
  ),
  ajustes: (
    <svg {...tracos}>
      <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="10" cy="17" r="2" />
    </svg>
  ),
}

/** "Bom dia" até 12h, "Boa tarde" até 18h, depois "Boa noite" */
function saudacao(d = new Date()): string {
  const h = d.getHours()
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'
}

function Indicador({ icone, rotulo, valor, detalhe, tom, para }: { icone: ReactNode; rotulo: string; valor: string; detalhe?: string; tom: 'azul' | 'ouro' | 'verde' | 'alerta'; para?: string }) {
  const corpo = (
    <>
      <span className={`painel__icone painel__icone--${tom}`}>{icone}</span>
      <span className="painel__texto">
        <span className="painel__rotulo">{rotulo}</span>
        <strong className="painel__valor">{valor}</strong>
        {detalhe && <span className="painel__detalhe">{detalhe}</span>}
      </span>
    </>
  )
  return para ? (
    <Link to={para} className="painel__card">
      {corpo}
    </Link>
  ) : (
    <div className="painel__card">{corpo}</div>
  )
}

/**
 * Aba Visão geral — tudo do app num lugar só, em blocos: gravar, ações rápidas,
 * Agenda (hoje/próximo), Imóveis (vagos/casas), Vistorias e OS (em andamento,
 * atrasadas, concluídas no mês) e a lista de hoje. Ajustes fica no topo.
 * Cada bloco carrega à parte: se um falhar, os outros continuam.
 */
export function Hoje() {
  const [eventos, setEventos] = useState<Evento[]>([])
  const [predios, setPredios] = useState<Predio[] | null>(null)
  const [vistoriasAbertas, setVistoriasAbertas] = useState<number | null>(null)
  const [ordens, setOrdens] = useState<OrdemServico[] | null>(null)
  const [auditorio, setAuditorio] = useState<Evento[] | null>(null)
  const [nome, setNome] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  const [agora, setAgora] = useState(() => new Date())
  const equipe = useEquipe()
  const { filtro, setFiltro, aplicar } = useFiltroDono()
  const visiveis = aplicar(eventos)

  const carregar = useCallback(async () => {
    // imóveis e nome são extras do painel: se falharem, a agenda continua
    listarPredios().then(setPredios).catch(() => setPredios(null))
    listarVistorias()
      .then((v) => setVistoriasAbertas(v.filter((x) => x.status !== 'concluida').length))
      .catch(() => setVistoriasAbertas(null))
    listarOS().then(setOrdens).catch(() => setOrdens(null))
    listarProximosAuditorio().then(setAuditorio).catch(() => setAuditorio(null))
    meuNome().then(setNome).catch(() => {})
    try {
      const hoje = inicioDoDia()
      setEventos(await listarEventos(hoje, somarDias(hoje, 1)))
      setErro(null)
    } catch {
      setErro('Não foi possível carregar a agenda')
    } finally {
      setCarregando(false)
    }
  }, [])

  useEffect(() => {
    carregar()
    // "próximo compromisso" e saudação andam com o relógio; ao voltar para a tela, recarrega
    const t = window.setInterval(() => setAgora(new Date()), 60_000)
    const aoVoltar = () => {
      if (document.visibilityState === 'visible') {
        setAgora(new Date())
        carregar()
      }
    }
    document.addEventListener('visibilitychange', aoVoltar)
    return () => {
      window.clearInterval(t)
      document.removeEventListener('visibilitychange', aoVoltar)
    }
  }, [carregar])

  useAcaoNotificacao(carregar)

  const pendentes = visiveis.filter((e) => e.status === 'pendente')
  const feitos = visiveis.filter((e) => e.status === 'concluido').length
  const proximo = pendentes.find((e) => new Date(e.inicio) >= agora)
  const atrasados = pendentes.filter((e) => new Date(e.inicio) < agora).length

  const emChoqueHoje = useMemo(() => idsEmConflito(eventos), [eventos])
  const aud = useMemo(() => {
    if (!auditorio) return null
    const r = resumoAuditorio(auditorio, agora)
    return { ...r, choques: r.proximo ? conflitos(r.proximo, auditorio) : [] }
  }, [auditorio, agora])

  const os = useMemo(() => (ordens ? calcularIndicadores(ordens, agora) : null), [ordens, agora])

  const imoveis = useMemo(() => {
    if (!predios) return null
    const locacao = resumir(predios.filter((p) => p.categoria !== 'temporada').flatMap((p) => p.unidades))
    const casas = resumir(predios.filter((p) => p.categoria === 'temporada').flatMap((p) => p.unidades))
    return { locacao, casas }
  }, [predios])

  return (
    <section className="painel">
      <header className="painel__ola">
        <Link to="/ajustes" className="painel__ajustes" aria-label="Ajustes">
          {Icone.ajustes}
        </Link>
        <h2>
          {saudacao(agora)}
          {nome ? `, ${nome}` : ''} <span aria-hidden="true">👋</span>
        </h2>
        <p className="sub">{dataPorExtenso(agora)}</p>
      </header>

      <Link to="/gravar" className="painel__cta">
        <span>
          <strong>Gravar agora</strong>
          <small>Compromisso, evento no auditório ou status de um imóvel</small>
        </span>
        <span className="painel__cta-icone" aria-hidden="true">
          <IconeMic tamanho={24} />
        </span>
      </Link>

      <div className="painel__acoes" role="group" aria-label="Ações rápidas">
        <Link to="/os/nova" className="painel__acao">
          <span className="painel__icone painel__icone--azul">{Icone.mais}</span>
          Nova OS
        </Link>
        <Link to="/vistorias" className="painel__acao">
          <span className="painel__icone painel__icone--azul">{Icone.vistoria}</span>
          Vistorias
        </Link>
        <Link to="/apartamentos" className="painel__acao">
          <span className="painel__icone painel__icone--azul">{Icone.predio}</span>
          Apartamentos
        </Link>
        <Link to="/calendario" className="painel__acao">
          <span className="painel__icone painel__icone--azul">{Icone.calendario}</span>
          Calendário
        </Link>
      </div>

      <div className="painel__blocos">
        <section className="painel__bloco" aria-labelledby="bloco-agenda">
          <h3 className="painel__secao" id="bloco-agenda">
            Agenda <Link to="/calendario">ver calendário →</Link>
          </h3>
          <div className="painel__grade">
            <Indicador
              tom="azul"
              icone={Icone.agenda}
              rotulo="Compromissos hoje"
              valor={carregando ? '…' : String(visiveis.length)}
              detalhe={carregando ? undefined : `${feitos} ${feitos === 1 ? 'concluído' : 'concluídos'}${atrasados ? ` · ${atrasados} ${atrasados === 1 ? 'atrasado' : 'atrasados'}` : ''}`}
            />
            <Indicador
              tom="azul"
              icone={Icone.relogio}
              rotulo="Próximo"
              valor={carregando ? '…' : proximo ? hora(proximo.inicio) : '—'}
              detalhe={carregando ? undefined : proximo ? proximo.titulo : 'nada mais hoje'}
            />
          </div>
        </section>

        <section className="painel__bloco" aria-labelledby="bloco-auditorio">
          <h3 className="painel__secao" id="bloco-auditorio">
            Auditório <Link to="/calendario?tipo=auditorio">ver eventos →</Link>
          </h3>
          {aud?.proximo ? (
            <Link
              to={`/calendario?tipo=auditorio&dia=${aud.proximo.inicio}`}
              className="painel__card auditorio-card"
              aria-label={`Próximo evento no auditório: ${aud.proximo.titulo}, ${dataDoEvento(aud.proximo.inicio)}`}
            >
              <span className="auditorio-card__data" aria-hidden="true">
                <b>{new Date(aud.proximo.inicio).getDate()}</b>
                <small>{new Date(aud.proximo.inicio).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}</small>
              </span>
              <span className="painel__texto">
                <span className="painel__rotulo">
                  Próximo evento · <strong className="auditorio-card__falta">{quandoFalta(aud.proximo.inicio, agora)}</strong>
                </span>
                <strong className="auditorio-card__titulo">{aud.proximo.titulo}</strong>
                <span className="painel__detalhe">
                  {dataDoEvento(aud.proximo.inicio).replace(/ às .*/, '')}, {faixaHorario(aud.proximo)}
                  {aud.total > 1 && ` · ${aud.total} eventos agendados`}
                </span>
                {aud.choques.length > 0 && (
                  <span className="auditorio-card__choque">
                    ⚠ Choque de horário com “{aud.choques[0].titulo}”{aud.choques.length > 1 ? ` e mais ${aud.choques.length - 1}` : ''}
                  </span>
                )}
              </span>
            </Link>
          ) : (
            <Link to="/gravar" className="painel__card auditorio-card auditorio-card--vazio">
              <span className="painel__icone painel__icone--roxo">{Icone.palco}</span>
              <span className="painel__texto">
                <span className="painel__rotulo">Auditório</span>
                <strong className="auditorio-card__titulo">{auditorio == null ? (carregando ? '…' : '—') : 'Nenhum evento agendado'}</strong>
                <span className="painel__detalhe">Para agendar, toque em Gravar e diga “evento no auditório dia 18 às 19h”.</span>
              </span>
            </Link>
          )}
        </section>

        <section className="painel__bloco" aria-labelledby="bloco-imoveis">
          <h3 className="painel__secao" id="bloco-imoveis">
            Imóveis <Link to="/apartamentos">ver apartamentos →</Link>
          </h3>
          <div className="painel__grade">
            <Indicador
              tom="ouro"
              icone={Icone.chave}
              rotulo="Vagos agora"
              valor={imoveis ? String(imoveis.locacao.vagos) : '—'}
              detalhe={imoveis ? `de ${imoveis.locacao.total} unidades` : undefined}
              para="/apartamentos"
            />
            <Indicador
              tom="ouro"
              icone={Icone.casa}
              rotulo="Outros imóveis"
              valor={imoveis ? String(imoveis.casas.ocupados) : '—'}
              detalhe={imoveis ? `ocupados de ${imoveis.casas.total}` : undefined}
              para="/apartamentos#temporada"
            />
          </div>
        </section>

        <section className="painel__bloco" aria-labelledby="bloco-servicos">
          <h3 className="painel__secao" id="bloco-servicos">
            Vistorias e OS <Link to="/os">ver OS →</Link>
          </h3>
          <div className="painel__grade">
            <Indicador
              tom="azul"
              icone={Icone.vistoria}
              rotulo="Vistorias em andamento"
              valor={vistoriasAbertas == null ? '—' : String(vistoriasAbertas)}
              para="/vistorias"
            />
            <Indicador
              tom="azul"
              icone={Icone.ferramenta}
              rotulo="OS abertas"
              valor={os ? String(os.abertas) : '—'}
              detalhe={os ? 'esperando a foto do resolvido' : undefined}
              para="/os"
            />
            <Indicador
              tom="verde"
              icone={Icone.ok}
              rotulo="Resolvidas no mês"
              valor={os ? String(os.concluidasMes) : '—'}
              detalhe={
                os
                  ? [
                      os.gastoMes > 0 && `${brl(os.gastoMes)} gastos`,
                      os.tempoMedioH != null && `média de ${os.tempoMedioH < 48 ? `${os.tempoMedioH}h` : `${Math.round(os.tempoMedioH / 24)} dias`}`,
                    ].filter(Boolean).join(' · ') || undefined
                  : undefined
              }
              para="/os?ver=arquivo"
            />
            <Indicador
              tom="ouro"
              icone={Icone.vistoria}
              rotulo="Arquivo de OS"
              valor={ordens ? String(ordens.filter((o) => o.status === 'concluida').length) : '—'}
              detalhe="resolvidas guardadas"
              para="/os?ver=arquivo"
            />
          </div>
        </section>
      </div>

      <h3 className="painel__secao">Agenda de hoje</h3>
      <FiltroDono filtro={filtro} onMudar={setFiltro} equipe={equipe} />
      {carregando && <p className="vazio">Carregando…</p>}
      {erro && <p className="erro">{erro}</p>}
      {!carregando && !erro && visiveis.length === 0 && (
        <p className="vazio">
          {eventos.length === 0
            ? 'Nada marcado para hoje. Toque em Gravar.'
            : filtro === 'minha'
              ? 'Nada seu para hoje.'
              : 'Nada da equipe para hoje.'}
        </p>
      )}
      <ul className="lista">
        {visiveis.map((e) => (
          <EventCard
            key={e.id}
            evento={e}
            emConflito={emChoqueHoje.has(e.id)}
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
    </section>
  )
}
