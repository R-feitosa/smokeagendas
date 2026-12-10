import { useState } from 'react'
import type { FiltroTipo as Filtro } from '../lib/auditorio'

const CHAVE = 'agenda.filtro.tipo'

function salvo(): Filtro {
  try {
    const f = localStorage.getItem(CHAVE)
    return f === 'compromissos' || f === 'auditorio' ? f : 'todos'
  } catch {
    return 'todos'
  }
}

/** Filtro do calendário por tipo, lembrado no aparelho */
export function useFiltroTipo() {
  const [filtro, setFiltroState] = useState<Filtro>(salvo)
  const setFiltro = (f: Filtro) => {
    setFiltroState(f)
    try {
      localStorage.setItem(CHAVE, f)
    } catch {
      /* sem armazenamento: só não lembra */
    }
  }
  return { filtro, setFiltro }
}

type Props = { filtro: Filtro; onMudar: (f: Filtro) => void }

/** Todos | Compromissos | Auditório — mesmo jeito do Tudo | Minha | Equipe */
export function FiltroTipo({ filtro, onMudar }: Props) {
  const opcoes: [Filtro, string][] = [
    ['todos', 'Todos'],
    ['compromissos', 'Compromissos'],
    ['auditorio', 'Auditório'],
  ]
  return (
    <div className="filtro-dono filtro-tipo" role="group" aria-label="Tipo">
      {opcoes.map(([f, rotulo]) => (
        <button key={f} type="button" aria-pressed={filtro === f} onClick={() => onMudar(f)}>
          {f === 'auditorio' && <i className="filtro-tipo__ponto" aria-hidden="true" />}
          {rotulo}
        </button>
      ))}
    </div>
  )
}
