import { useState } from 'react'
import type { Evento, Recorrencia } from '../lib/types'
import { hora, rotuloAntecedencia } from '../lib/datas'
import { IconeSino } from './Icones'
import { EditarEvento } from './EditarEvento'
import { duracaoMin, faixaHorario, rotuloDuracao } from '../lib/auditorio'

const REPETE: Record<NonNullable<Recorrencia>, string> = {
  diaria: 'repete todo dia',
  semanal: 'repete toda semana',
  mensal: 'repete todo mês',
}

type Props = {
  evento: Evento
  onConcluir: (id: string) => void
  onExcluir: (id: string) => void
  /** depois de adiar/editar (toque no compromisso): recarregar a lista */
  onEditado?: () => void
  /** evento do auditório que bate com outro no mesmo horário */
  emConflito?: boolean
}

export function EventCard({ evento, onConcluir, onExcluir, onEditado, emConflito = false }: Props) {
  const auditorio = evento.tipo === 'auditorio'
  const feito = evento.status === 'concluido'
  const [aberto, setAberto] = useState(false)
  // repetição só prevista (ainda não gravada) não tem o que editar
  const editavel = !!onEditado && !evento.prevista && !feito
  return (
    <li className={`card ${feito ? 'card--feito' : ''} ${evento.prevista ? 'card--prevista' : ''} ${auditorio ? 'card--auditorio' : ''} ${auditorio && emConflito && !feito ? 'card--choque' : ''}`}>
      <div className="card__hora">{hora(evento.inicio)}</div>
      <div
        className={`card__corpo ${editavel ? 'card__corpo--toque' : ''}`}
        {...(editavel && {
          role: 'button',
          tabIndex: 0,
          'aria-label': `${evento.titulo}: adiar ou editar`,
          onClick: () => setAberto(true),
          onKeyDown: (e: React.KeyboardEvent) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              setAberto(true)
            }
          },
        })}
      >
        {auditorio && <span className="selo selo--auditorio">Auditório</span>}
        {auditorio && emConflito && !feito && <span className="selo selo--choque">⚠ Choque de horário</span>}
        {evento.responsavel && <span className="selo selo--pessoa">{evento.responsavel}</span>}
        <strong>{evento.titulo}</strong>
        {evento.descricao && <p>{evento.descricao}</p>}
        {auditorio && (
          <small className="card__faixa">
            {faixaHorario(evento)} · {rotuloDuracao(duracaoMin(evento))}
            {!evento.fim && ' (padrão)'}
          </small>
        )}
        <small>
          <IconeSino /> {evento.lembrar_min_antes > 0 ? `${rotuloAntecedencia(evento.lembrar_min_antes)} antes` : rotuloAntecedencia(0)}
          {evento.recorrencia ? ` · ${REPETE[evento.recorrencia]}` : ''}
        </small>
        {evento.prevista && <span className="selo">Prevista</span>}
        {editavel && <span className="card__dica">Toque para adiar ou editar</span>}
      </div>
      {aberto && onEditado && <EditarEvento evento={evento} onMudou={onEditado} onFechar={() => setAberto(false)} />}
      {!evento.prevista && (
        <div className="card__acoes">
          {!feito && (
            <button aria-label="Concluir" onClick={() => onConcluir(evento.id)}>
              ✓
            </button>
          )}
          <button aria-label="Excluir" onClick={() => onExcluir(evento.id)}>
            ✕
          </button>
        </div>
      )}
    </li>
  )
}
