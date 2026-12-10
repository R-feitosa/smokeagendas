import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ContratoFormulario } from '../../components/contratos/ContratoFormulario'
import { criarContrato, listarImoveis, listarModelos, modelosDoImovel, obterContrato, type Contrato, type ImovelContrato } from '../../lib/contratos/api'
import { tituloDoContrato, valoresIniciais, type Modelo } from '../../lib/contratos/modelo'

/**
 * Novo contrato: /contratos/novo?modelo=predio (molde escolhido), ?unidade=ID (atalho da ficha
 * do apartamento: escolhe o molde sozinho se só um servir) e ?base=ID (usar contrato antigo como base).
 */
export function ContratoNovo() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const chave = params.get('modelo')
  const unidadeParam = params.get('unidade')
  const baseId = params.get('base')

  const [modelos, setModelos] = useState<Modelo[] | null>(null)
  const [imoveis, setImoveis] = useState<ImovelContrato[] | null>(null)
  const [base, setBase] = useState<Contrato | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    Promise.all([listarModelos(), listarImoveis(), baseId ? obterContrato(baseId) : Promise.resolve(null)])
      .then(([m, i, b]) => {
        setModelos(m)
        setImoveis(i)
        setBase(b)
      })
      .catch(() => setErro('Não foi possível carregar os moldes. Confira a conexão e tente de novo.'))
  }, [baseId])

  const imovelParam = imoveis?.find((i) => i.unidade_id === (unidadeParam ?? base?.unidade_id)) ?? null
  const candidatos = useMemo(() => (modelos && imovelParam ? modelosDoImovel(modelos, imovelParam) : modelos ?? []), [modelos, imovelParam])
  const modelo = modelos?.find((m) => m.chave === (chave ?? base?.modelo.chave)) ?? (!chave && candidatos.length === 1 ? candidatos[0] : null)

  const inicial = useMemo(() => {
    if (!modelo) return null
    const dados = imovelParam ? { numero: imovelParam.numero, predio: imovelParam.predio_documento, endereco: imovelParam.endereco } : null
    const valores = valoresIniciais(modelo, dados)
    // contrato base do mesmo molde: aproveita tudo, menos a data do contrato (fica a de hoje)
    if (base && base.modelo.chave === modelo.chave)
      for (const c of modelo.campos) if (!c.formula && c.padrao !== 'hoje' && base.valores[c.chave] !== undefined) valores[c.chave] = base.valores[c.chave]
    return { unidade_id: imovelParam?.unidade_id ?? null, valores }
  }, [modelo, imovelParam, base])

  if (erro) return <p className="erro">{erro}</p>
  if (!modelos || !imoveis) return <p className="vazio">Carregando…</p>

  if (!modelo || !inicial)
    return (
      <section className="ct">
        <Link to="/contratos" className="voltar">‹ Contratos</Link>
        <h2>Qual contrato?</h2>
        {imovelParam && <p className="sub">Para {imovelParam.rotulo}.</p>}
        {candidatos.length === 0 && <p className="vazio">Nenhum molde serve para este imóvel.</p>}
        <ul className="ct-moldes">
          {candidatos.map((m) => (
            <li key={m.id}>
              <button
                type="button"
                className="ct-molde"
                onClick={() => setParams((p) => {
                  p.set('modelo', m.chave)
                  return p
                })}
              >
                <span className="ct-molde__texto">
                  <strong>{m.nome}</strong>
                  {m.descricao && <small>{m.descricao}</small>}
                </span>
                <span className="ct-molde__seta" aria-hidden="true">›</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    )

  return (
    <section className="ct">
      <Link to="/contratos" className="voltar">‹ Contratos</Link>
      <h2>{modelo.nome}</h2>
      <p className="sub">
        {base ? 'Partindo de um contrato anterior: confira os dados do novo cliente. ' : ''}
        Os campos com * são obrigatórios. Valores por extenso, totais e datas saem sozinhos no contrato.
      </p>
      <ContratoFormulario
        key={modelo.id}
        modelo={modelo}
        imoveis={imoveis}
        inicial={inicial}
        rotuloSalvar="Gerar contrato"
        onCancelar={() => navigate('/contratos')}
        onSalvar={async ({ unidade_id, valores, imovel }) => {
          const c = await criarContrato({ modelo, unidade_id, valores, titulo: tituloDoContrato(modelo, valores, imovel?.rotulo).slice(0, 200) })
          navigate(`/contratos/${c.id}`, { replace: true })
        }}
      />
    </section>
  )
}
