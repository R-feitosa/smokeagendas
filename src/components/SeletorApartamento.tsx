import { useEffect, useState } from 'react'
import { listarPredios } from '../lib/api'
import { nomeUnidade } from '../lib/apartamentos'
import type { Predio } from '../lib/types'

type Props = {
  valor: string
  onMudar: (unidadeId: string) => void
  disabled?: boolean
  /** sem a opção "Sem apartamento" (ex.: vistoria precisa de um imóvel) */
  obrigatorio?: boolean
}

/**
 * Escolha do apartamento da OS: prédios de locação agrupados (Apto/Sala) e as casas
 * (escritório, residência, casas) num grupo à parte. Vazio = OS fora de imóvel. A lista vem da aba Apartamentos.
 */
export function SeletorApartamento({ valor, onMudar, disabled, obrigatorio = false }: Props) {
  const [predios, setPredios] = useState<Predio[] | null>(null)
  const [erro, setErro] = useState(false)

  useEffect(() => {
    listarPredios()
      .then(setPredios)
      .catch(() => setErro(true))
  }, [])

  const locacao = (predios ?? []).filter((p) => p.categoria !== 'temporada' && p.unidades.length)
  const casas = (predios ?? []).filter((p) => p.categoria === 'temporada' && p.unidades.length)

  return (
    <>
      <select value={valor} onChange={(e) => onMudar(e.target.value)} disabled={disabled || !predios} required={obrigatorio}>
        <option value="" disabled={obrigatorio && !!predios}>
          {!predios ? (erro ? 'Lista indisponível' : 'Carregando…') : obrigatorio ? 'Escolha o imóvel…' : 'Sem apartamento (outro local)'}
        </option>
        {locacao.map((p) => (
          <optgroup key={p.id} label={p.nome}>
            {p.unidades.map((u) => (
              <option key={u.id} value={u.id}>
                {p.nome} · {nomeUnidade(p, u)}{u.status === 'vago' ? ' (vago)' : ''}
              </option>
            ))}
          </optgroup>
        ))}
        {casas.length > 0 && (
          <optgroup label="Outros imóveis">
            {casas.flatMap((p) =>
              p.unidades.map((u) => (
                <option key={u.id} value={u.id}>
                  {p.nome}
                </option>
              )),
            )}
          </optgroup>
        )}
      </select>
      {erro && (
        <small className="erro">
          Não foi possível carregar os apartamentos.{obrigatorio ? ' Confira a conexão e tente de novo.' : ' A OS pode ser aberta sem vínculo.'}
        </small>
      )}
    </>
  )
}
