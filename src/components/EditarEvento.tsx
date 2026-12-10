import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { editarEvento, encerrarSerie, type CamposEvento } from '../lib/api'
import { camposAdiados, OPCOES_ADIAR, novoInicio, type OpcaoAdiar } from '../lib/adiar'
import { dataPorExtenso, hora } from '../lib/datas'
import type { Evento, Rascunho } from '../lib/types'
import { ConfirmEvento } from './ConfirmEvento'

type Props = {
  evento: Evento
  /** depois de salvar/adiar: recarregar a lista */
  onMudou: () => void
  onFechar: () => void
}

const TEMPO_SAIDA = 190 // ms, igual à animação folha-desce

/**
 * Folha do compromisso: adiar com um toque (+1 hora, amanhã, próxima semana) ou
 * corrigir tudo (título, dia e hora, aviso, de quem é, detalhes).
 * O aviso é rearmado pelo banco quando o horário muda.
 */
export function EditarEvento({ evento, onMudou, onFechar }: Props) {
  const dlg = useRef<HTMLDialogElement>(null)
  const saida = useRef<number>()
  const [saindo, setSaindo] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [editando, setEditando] = useState(false)

  useLayoutEffect(() => {
    const d = dlg.current
    if (d && !d.open) d.showModal()
  }, [])
  useEffect(() => () => window.clearTimeout(saida.current), [])

  function fechar() {
    if (saindo) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return dlg.current?.close()
    setSaindo(true)
    saida.current = window.setTimeout(() => dlg.current?.close(), TEMPO_SAIDA)
  }

  async function gravar(campos: CamposEvento) {
    setSalvando(true)
    setErro(null)
    try {
      await editarEvento(evento.id, campos)
      onMudou()
      fechar()
    } catch {
      setErro('Não foi possível salvar. Confira a conexão e tente de novo.')
    } finally {
      setSalvando(false)
    }
  }

  async function pararDeRepetir() {
    if (!window.confirm('Parar de repetir? As próximas repetições pendentes são canceladas; esta fica.')) return
    setSalvando(true)
    setErro(null)
    try {
      await encerrarSerie(evento.id)
      onMudou()
      fechar()
    } catch {
      setErro('Não foi possível encerrar a repetição.')
    } finally {
      setSalvando(false)
    }
  }

  const rascunho: Rascunho = {
    titulo: evento.titulo,
    descricao: evento.descricao,
    inicio: evento.inicio,
    fim: evento.fim,
    lembrar_min_antes: evento.lembrar_min_antes,
    recorrencia: evento.recorrencia,
    transcricao: null,
    responsavel: evento.responsavel,
    tipo: evento.tipo,
  }
  const quando = new Date(evento.inicio)
  const previa = (o: OpcaoAdiar) => {
    const d = novoInicio(evento.inicio, o)
    const hoje = new Date()
    const mesmoDia = d.toDateString() === hoje.toDateString()
    return mesmoDia ? hora(d.toISOString()) : `${d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })} ${hora(d.toISOString())}`
  }

  return (
    <dialog
      ref={dlg}
      className={`folha ${saindo ? 'folha--saindo' : ''}`}
      aria-labelledby="evento-titulo"
      onClose={onFechar}
      onCancel={(e) => {
        e.preventDefault()
        if (!salvando) fechar()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !salvando) fechar()
      }}
    >
      <div className="folha__corpo">
        <span className="folha__alca" aria-hidden="true" />
        <p className="folha__predio">{evento.responsavel ? `Compromisso de ${evento.responsavel}` : 'Compromisso'}</p>
        <h2 id="evento-titulo" className="folha__titulo">{evento.titulo}</h2>
        <p className="folha__status">
          <strong>{dataPorExtenso(quando)}</strong> às {hora(evento.inicio)}
        </p>

        {erro && <p className="erro">{erro}</p>}

        {!editando ? (
          <>
            <p className="evento-folha__rotulo">Adiar para</p>
            <div className="evento-folha__adiar">
              {OPCOES_ADIAR.map((o) => (
                <button key={o.id} type="button" className="evento-folha__opcao" disabled={salvando} onClick={() => gravar(camposAdiados(evento, o.id))}>
                  <strong>{o.rotulo}</strong>
                  <small>{previa(o.id)}</small>
                </button>
              ))}
            </div>
            <button type="button" className="btn btn--sec btn--bloco evento-folha__editar" disabled={salvando} onClick={() => setEditando(true)}>
              Editar compromisso
            </button>
            {evento.recorrencia && (
              <button type="button" className="os-basica__link" disabled={salvando} onClick={pararDeRepetir}>
                parar de repetir
              </button>
            )}
          </>
        ) : (
          <ConfirmEvento
            rascunho={rascunho}
            salvando={salvando}
            semRepetir
            eventoId={evento.id}
            rotuloSalvar="Salvar alterações"
            rotuloDescartar="Cancelar"
            onDescartar={() => setEditando(false)}
            onSalvar={(r) => {
              // mudou o horário: o fim (se houver) anda junto
              const delta = new Date(r.inicio).getTime() - new Date(evento.inicio).getTime()
              gravar({
                titulo: r.titulo,
                descricao: r.descricao,
                inicio: r.inicio,
                fim:
                  r.tipo === 'auditorio'
                    ? r.fim
                    : evento.fim
                      ? new Date(new Date(evento.fim).getTime() + delta).toISOString()
                      : null,
                lembrar_min_antes: r.lembrar_min_antes,
                responsavel: r.responsavel ?? null,
                tipo: r.tipo ?? evento.tipo,
              })
            }}
          />
        )}
      </div>
    </dialog>
  )
}
