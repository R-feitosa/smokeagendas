import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { criarEvento } from '../lib/api'
import { inicioSugerido } from '../lib/datas'
import type { Rascunho, TipoEvento } from '../lib/types'
import { ConfirmEvento } from './ConfirmEvento'

type Props = {
  /** dia selecionado no calendário */
  dia: Date
  /** tipo já marcado (no filtro "Auditório", abre como evento do auditório) */
  tipo?: TipoEvento
  /** depois de salvar: recarregar o calendário */
  onCriado: () => void
  onFechar: () => void
}

const TEMPO_SAIDA = 190 // ms, igual à animação folha-desce

/** Adicionar um compromisso à mão, sem gravar áudio: mesma conferência da gravação. */
export function NovoEvento({ dia, tipo = 'compromisso', onCriado, onFechar }: Props) {
  const dlg = useRef<HTMLDialogElement>(null)
  const saida = useRef<number>()
  const [saindo, setSaindo] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [rascunho] = useState<Rascunho>(() => ({
    titulo: '',
    descricao: null,
    inicio: inicioSugerido(dia).toISOString(),
    fim: null,
    lembrar_min_antes: 30,
    recorrencia: null,
    transcricao: null,
    responsavel: null,
    tipo,
  }))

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

  async function salvar(r: Rascunho) {
    setSalvando(true)
    setErro(null)
    try {
      await criarEvento(r)
      onCriado()
      fechar()
    } catch {
      setErro('Não foi possível salvar. Confira a conexão e tente de novo.')
    } finally {
      setSalvando(false)
    }
  }

  return (
    <dialog
      ref={dlg}
      className={`folha ${saindo ? 'folha--saindo' : ''}`}
      aria-labelledby="novo-evento-titulo"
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
        <p className="folha__predio">Adicionar à mão</p>
        <h2 id="novo-evento-titulo" className="folha__titulo">Novo compromisso</h2>
        {erro && <p className="erro">{erro}</p>}
        <ConfirmEvento rascunho={rascunho} salvando={salvando} onSalvar={salvar} onDescartar={fechar} rotuloDescartar="Cancelar" />
      </div>
    </dialog>
  )
}
