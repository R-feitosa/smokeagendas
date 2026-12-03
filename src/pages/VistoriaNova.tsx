import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { SeletorApartamento } from '../components/SeletorApartamento'
import { iniciarVistoriaBasica } from '../lib/api'
import { TIPOS_VISTORIA, type TipoVistoria } from '../lib/vistoria'

/**
 * Abrir vistoria básica à mão: só o imóvel e o tipo. O resto (estado geral, observações,
 * fotos) é preenchido na tela da vistoria, que salva sozinha.
 */
export function VistoriaNova() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [unidadeId, setUnidadeId] = useState(params.get('unidade') ?? '')
  const [tipo, setTipo] = useState<TipoVistoria>('rotina')
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  async function abrir(e: React.FormEvent) {
    e.preventDefault()
    if (!unidadeId) return setErro('Escolha o imóvel.')
    setSalvando(true)
    setErro(null)
    try {
      const id = await iniciarVistoriaBasica(unidadeId, tipo)
      navigate(`/vistorias/${id}`, { replace: true })
    } catch {
      setErro('Não foi possível abrir a vistoria. Confira a conexão e tente de novo.')
      setSalvando(false)
    }
  }

  return (
    <section>
      <Link to={params.get('unidade') ? '/apartamentos' : '/vistorias'} className="voltar">
        ← {params.get('unidade') ? 'Apartamentos' : 'Vistorias'}
      </Link>
      <h2>Nova vistoria básica</h2>
      <p className="sub os__datas">Sem o checklist item a item: imóvel, estado geral, observações e fotos.</p>

      <form className="vist-basica__campos" onSubmit={abrir}>
        <label>
          Imóvel
          <SeletorApartamento valor={unidadeId} onMudar={setUnidadeId} disabled={salvando} obrigatorio />
        </label>
        <div className="vist-basica__grupo">
          <span>Tipo de vistoria</span>
          <div className="vist-basica__opcoes" role="group" aria-label="Tipo de vistoria">
            {TIPOS_VISTORIA.map(([t, r]) => (
              <button key={t} type="button" aria-pressed={tipo === t} disabled={salvando} onClick={() => setTipo(t)}>
                {r}
              </button>
            ))}
          </div>
        </div>
        {erro && <p className="erro">{erro}</p>}
        <button type="submit" className="btn btn--bloco" disabled={salvando || !unidadeId}>
          {salvando ? 'Abrindo…' : 'Abrir vistoria'}
        </button>
      </form>
    </section>
  )
}
