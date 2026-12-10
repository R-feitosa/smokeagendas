import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ContratoFormulario } from '../../components/contratos/ContratoFormulario'
import { atualizarContrato, listarImoveis, obterContrato, type Contrato, type ImovelContrato } from '../../lib/contratos/api'
import { tituloDoContrato } from '../../lib/contratos/modelo'

/** Corrigir um contrato já gerado (usa o molde salvo junto com ele, mesmo que o molde mude depois). */
export function ContratoEditar() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const [contrato, setContrato] = useState<Contrato | null>(null)
  const [imoveis, setImoveis] = useState<ImovelContrato[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    Promise.all([obterContrato(id), listarImoveis()])
      .then(([c, i]) => {
        setContrato(c)
        setImoveis(i)
      })
      .catch(() => setErro('Não foi possível abrir o contrato.'))
  }, [id])

  if (erro) return <p className="erro">{erro}</p>
  if (!contrato || !imoveis) return <p className="vazio">Carregando…</p>

  return (
    <section className="ct">
      <Link to={`/contratos/${id}`} className="voltar">‹ Contrato</Link>
      <h2>Corrigir contrato</h2>
      <p className="sub">{contrato.modelo.nome}</p>
      <ContratoFormulario
        modelo={contrato.modelo}
        imoveis={imoveis}
        inicial={{ unidade_id: contrato.unidade_id, valores: contrato.valores }}
        rotuloSalvar="Salvar correções"
        onCancelar={() => navigate(`/contratos/${id}`)}
        onSalvar={async ({ unidade_id, valores, imovel }) => {
          const atual = imoveis.find((i) => i.unidade_id === unidade_id) ?? imovel
          await atualizarContrato(id, { unidade_id, valores, titulo: tituloDoContrato(contrato.modelo, valores, atual?.rotulo).slice(0, 200) })
          navigate(`/contratos/${id}`, { replace: true })
        }}
      />
    </section>
  )
}
