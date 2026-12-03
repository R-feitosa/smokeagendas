import { useCallback, useEffect, useState } from 'react'
import { BotoesFoto } from './BotoesFoto'
import { enviarFotoVistoria, excluirFotoVistoria, legendarFotoVistoria, listarFotosVistoria, type FotoVistoria } from '../lib/vistoriaFotos'
import { IconeLapis, IconeLixeira } from './Icones'

type Props = {
  vistoriaId: string
  travada: boolean
  /** avisa quantas fotos há (a básica só conclui com ao menos uma) */
  onQuantidade?: (n: number) => void
  dica?: string
}

/** Registro fotográfico da vistoria: câmera direto no celular, várias de uma vez, legenda e remoção. */
export function FotosVistoria({ vistoriaId, travada, onQuantidade, dica }: Props) {
  const [fotos, setFotos] = useState<FotoVistoria[] | null>(null)
  const [enviando, setEnviando] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    try {
      const f = await listarFotosVistoria(vistoriaId)
      setFotos(f)
      onQuantidade?.(f.length)
    } catch {
      setErro('Não foi possível carregar as fotos.')
    }
  }, [vistoriaId, onQuantidade])

  useEffect(() => {
    carregar()
  }, [carregar])

  async function anexar(arquivos: File[]) {
    setErro(null)
    try {
      for (let i = 0; i < arquivos.length; i++) {
        setEnviando(`Enviando foto ${i + 1} de ${arquivos.length}…`)
        await enviarFotoVistoria(vistoriaId, arquivos[i])
      }
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao enviar a foto')
    } finally {
      setEnviando(null)
      carregar()
    }
  }

  return (
    <div className="vist-fotos">
      {dica && !travada && <p className="sub vist-fotos__dica">{dica}</p>}
      {fotos && fotos.length > 0 && (
        <ul className="fotos__grade">
          {fotos.map((f) => (
            <li key={f.id} className="foto vist-fotos__foto">
              <a href={f.url} target="_blank" rel="noreferrer">
                {f.url ? <img src={f.url} alt={f.legenda ?? 'Foto da vistoria'} loading="lazy" /> : <span>sem prévia</span>}
              </a>
              {f.legenda && <small className="vist-fotos__legenda">{f.legenda}</small>}
              <small>{new Date(f.criado_em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</small>
              {!travada && (
                <div className="vist-fotos__acoes">
                  <button
                    type="button"
                    aria-label="Legenda"
                    onClick={async () => {
                      const l = window.prompt('Legenda da foto (ex.: Sala, parede da janela)', f.legenda ?? '')
                      if (l === null) return
                      try {
                        await legendarFotoVistoria(f.id, l)
                        carregar()
                      } catch (e) {
                        setErro(e instanceof Error ? e.message : 'Falha')
                      }
                    }}
                  >
                    <IconeLapis />
                  </button>
                  <button
                    type="button"
                    aria-label="Remover foto"
                    onClick={async () => {
                      if (!window.confirm('Remover esta foto?')) return
                      try {
                        await excluirFotoVistoria(f)
                      } catch (e) {
                        setErro(e instanceof Error ? e.message : 'Falha')
                      } finally {
                        carregar()
                      }
                    }}
                  >
                    <IconeLixeira />
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {fotos && fotos.length === 0 && travada && <p className="vazio">Sem fotos.</p>}
      {enviando && <p className="sub">{enviando}</p>}
      {erro && <p className="erro">{erro}</p>}
      {!travada && (
        <>
          <BotoesFoto disabled={!!enviando} onArquivos={anexar} />
        </>
      )}
    </div>
  )
}
