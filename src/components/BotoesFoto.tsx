import { useRef } from 'react'
import { IconeCamera, IconeGaleria } from './Icones'

type Props = {
  onArquivos: (arquivos: File[]) => void
  disabled?: boolean
}

/**
 * Dois jeitos de pôr foto: tirar na hora (abre a câmera) ou escolher da galeria.
 * Precisa de dois campos: com `capture` o celular vai direto para a câmera e não
 * oferece a galeria (no Android isso é sempre assim).
 */
export function BotoesFoto({ onArquivos, disabled }: Props) {
  const camera = useRef<HTMLInputElement>(null)
  const galeria = useRef<HTMLInputElement>(null)
  const aoEscolher = (e: React.ChangeEvent<HTMLInputElement>) => {
    const a = Array.from(e.target.files ?? [])
    e.target.value = '' // permite escolher a mesma foto de novo
    if (a.length) onArquivos(a)
  }
  return (
    <div className="botoes-foto">
      <button type="button" className="btn btn--sec btn--icone" disabled={disabled} onClick={() => camera.current?.click()}>
        <IconeCamera /> Tirar foto
      </button>
      <button type="button" className="btn btn--sec btn--icone" disabled={disabled} onClick={() => galeria.current?.click()}>
        <IconeGaleria /> Galeria
      </button>
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={aoEscolher} aria-label="Tirar foto" />
      <input ref={galeria} type="file" accept="image/*" multiple hidden onChange={aoEscolher} aria-label="Escolher fotos da galeria" />
    </div>
  )
}
