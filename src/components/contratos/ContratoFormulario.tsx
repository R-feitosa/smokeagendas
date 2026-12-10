import { useMemo, useState } from 'react'
import { imoveisDoModelo, type ImovelContrato } from '../../lib/contratos/api'
import { reaisPorExtenso } from '../../lib/contratos/extenso'
import {
  aplicarImovel,
  conferir,
  formatarCpfCnpj,
  formatarTelefone,
  lerMoeda,
  moeda,
  textoDoCampo,
  valorCalculado,
  type Campo,
  type Modelo,
  type Valores,
} from '../../lib/contratos/modelo'

type Props = {
  modelo: Modelo
  imoveis: ImovelContrato[]
  inicial: { unidade_id: string | null; valores: Valores }
  rotuloSalvar: string
  onSalvar: (r: { unidade_id: string | null; valores: Valores; imovel: ImovelContrato | null }) => Promise<void>
  onCancelar?: () => void
}

const dadosDoImovel = (i: ImovelContrato) => ({ numero: i.numero, predio: i.predio_documento, endereco: i.endereco })

/** Formulário gerado pelo molde: o colaborador só digita os dados do novo contrato. */
export function ContratoFormulario({ modelo, imoveis, inicial, rotuloSalvar, onSalvar, onCancelar }: Props) {
  const [valores, setValores] = useState<Valores>(inicial.valores)
  const [unidadeId, setUnidadeId] = useState<string>(inicial.unidade_id ?? '')
  const [tentou, setTentou] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const opcoesImovel = useMemo(() => imoveisDoModelo(modelo, imoveis), [modelo, imoveis])
  const imovel = opcoesImovel.find((i) => i.unidade_id === unidadeId) ?? null
  const problemas = useMemo(() => conferir(modelo, valores), [modelo, valores])
  const imovelFalta = !!modelo.imovel?.obrigatorio && !imovel
  const bloqueios = problemas.filter((p) => p.bloqueia)
  const avisos = problemas.filter((p) => !p.bloqueia)
  const erroDo = (chave: string) => (tentou ? problemas.find((p) => p.campo === chave)?.mensagem : undefined)

  const grupos = useMemo(() => {
    const g = new Map<string, Campo[]>()
    for (const c of modelo.campos) g.set(c.grupo ?? 'Dados', [...(g.get(c.grupo ?? 'Dados') ?? []), c])
    return [...g.entries()]
  }, [modelo])

  const porPredio = useMemo(() => {
    const g = new Map<string, ImovelContrato[]>()
    for (const i of opcoesImovel) g.set(i.predio_nome, [...(g.get(i.predio_nome) ?? []), i])
    return [...g.entries()]
  }, [opcoesImovel])

  const mudar = (chave: string, v: string | string[][]) => setValores((x) => ({ ...x, [chave]: v }))

  function escolherImovel(id: string) {
    setUnidadeId(id)
    const i = opcoesImovel.find((x) => x.unidade_id === id)
    if (i) setValores((v) => aplicarImovel(modelo, v, dadosDoImovel(i)))
  }

  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    setTentou(true)
    setErro(null)
    if (imovelFalta || bloqueios.length) {
      setErro(imovelFalta ? 'Escolha o imóvel do contrato.' : `Corrija ${bloqueios.length === 1 ? 'o item marcado' : `os ${bloqueios.length} itens marcados`} antes de gerar.`)
      return
    }
    setSalvando(true)
    try {
      await onSalvar({ unidade_id: imovel?.unidade_id ?? null, valores, imovel })
    } catch (x) {
      setErro(x instanceof Error ? x.message : 'Não foi possível salvar o contrato')
      setSalvando(false)
    }
  }

  function campo(c: Campo) {
    const id = `ct-${c.chave}`
    const err = erroDo(c.chave)
    const bruto = valores[c.chave]
    const texto = typeof bruto === 'string' ? bruto : ''

    if (c.formula) {
      const v = textoDoCampo({ modelo, valores }, c.chave)
      const extenso = c.tipo === 'moeda' && v ? reaisPorExtenso(Number(valorCalculado({ modelo, valores }, c.chave) ?? 0)) : null
      return (
        <div key={c.chave} className="ct-campo ct-campo--calc">
          <span className="ct-campo__rotulo">{c.rotulo}</span>
          <output className="ct-calc">{v || '—'}</output>
          {extenso && <small className="ct-campo__dica">{extenso}</small>}
        </div>
      )
    }

    if (c.tipo === 'tabela') {
      const linhas = Array.isArray(bruto) ? bruto : []
      const cols = c.colunas ?? []
      const setLinha = (i: number, j: number, v: string) => mudar(c.chave, linhas.map((l, k) => (k === i ? l.map((x, m) => (m === j ? v : x)) : l)))
      return (
        <fieldset key={c.chave} className={`ct-tabela ${err ? 'ct-campo--erro' : ''}`}>
          <legend className="ct-campo__rotulo">
            {c.rotulo}
            {c.obrigatorio && <span aria-hidden="true"> *</span>}
          </legend>
          {c.ajuda && <small className="ct-campo__dica">{c.ajuda}</small>}
          {linhas.map((l, i) => (
            <div key={i} className="ct-tabela__linha">
              {cols.map((col, j) => (
                <input key={col.chave} aria-label={`${col.rotulo} (linha ${i + 1})`} placeholder={col.rotulo} value={l[j] ?? ''} onChange={(e) => setLinha(i, j, e.target.value)} disabled={salvando} />
              ))}
              <button type="button" className="ct-tabela__tirar" aria-label={`Tirar linha ${i + 1}`} onClick={() => mudar(c.chave, linhas.filter((_, k) => k !== i))} disabled={salvando || linhas.length <= 1}>
                ×
              </button>
            </div>
          ))}
          <button type="button" className="btn btn--sec btn--peq" onClick={() => mudar(c.chave, [...linhas, cols.map(() => '')])} disabled={salvando}>
            + Linha
          </button>
          {err && <small className="erro">{err}</small>}
        </fieldset>
      )
    }

    if (c.tipo === 'opcao') {
      return (
        <div key={c.chave} className="ct-campo">
          <span className="ct-campo__rotulo" id={id}>{c.rotulo}</span>
          <div className="chips" role="radiogroup" aria-labelledby={id}>
            {(c.opcoes ?? []).map((o) => (
              <button key={o} type="button" role="radio" aria-checked={texto === o} className={`chip ${texto === o ? 'chip--on' : ''}`} onClick={() => mudar(c.chave, o)} disabled={salvando}>
                {o}
              </button>
            ))}
          </div>
        </div>
      )
    }

    const extenso = c.tipo === 'moeda' && lerMoeda(texto) != null ? reaisPorExtenso(lerMoeda(texto)!) : null
    const comum = {
      id,
      value: texto,
      disabled: salvando,
      required: c.obrigatorio,
      'aria-invalid': !!err,
      'aria-describedby': err ? `${id}-erro` : undefined,
      placeholder: c.exemplo ?? (c.tipo === 'moeda' ? '0,00' : undefined),
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => mudar(c.chave, e.target.value),
    }
    const aoSair = () => {
      if (c.tipo === 'cpf' || c.tipo === 'cpf_cnpj') mudar(c.chave, formatarCpfCnpj(texto))
      if (c.tipo === 'telefone') mudar(c.chave, formatarTelefone(texto))
      if (c.tipo === 'moeda' && lerMoeda(texto) != null) mudar(c.chave, moeda(lerMoeda(texto)!).replace('R$', '').trim())
    }
    return (
      <div key={c.chave} className={`ct-campo ${err ? 'ct-campo--erro' : ''} ${c.tipo === 'texto_longo' ? 'ct-campo--largo' : ''}`}>
        <label htmlFor={id} className="ct-campo__rotulo">
          {c.rotulo}
          {c.obrigatorio && <span aria-hidden="true"> *</span>}
        </label>
        {c.tipo === 'texto_longo' ? (
          <textarea {...comum} rows={3} />
        ) : c.tipo === 'moeda' ? (
          <div className="ct-moeda">
            <span aria-hidden="true">R$</span>
            <input {...comum} inputMode="decimal" onBlur={aoSair} />
          </div>
        ) : (
          <input
            {...comum}
            onBlur={aoSair}
            type={c.tipo === 'data' ? 'date' : c.tipo === 'email' ? 'email' : c.tipo === 'telefone' ? 'tel' : 'text'}
            inputMode={c.tipo === 'cpf' || c.tipo === 'cpf_cnpj' || c.tipo === 'inteiro' ? 'numeric' : c.tipo === 'telefone' ? 'tel' : undefined}
            autoComplete="off"
          />
        )}
        {extenso && <small className="ct-campo__dica">{extenso}</small>}
        {c.ajuda && !extenso && <small className="ct-campo__dica">{c.ajuda}</small>}
        {err && (
          <small className="erro" id={`${id}-erro`}>
            {err}
          </small>
        )}
      </div>
    )
  }

  return (
    <form className="ct-form" onSubmit={salvar} noValidate>
      {modelo.imovel && (
        <fieldset className="ct-grupo">
          <legend>Imóvel</legend>
          <div className={`ct-campo ${tentou && imovelFalta ? 'ct-campo--erro' : ''}`}>
            <label htmlFor="ct-imovel" className="ct-campo__rotulo">
              Qual imóvel{modelo.imovel.obrigatorio && <span aria-hidden="true"> *</span>}
            </label>
            <select id="ct-imovel" value={unidadeId} onChange={(e) => escolherImovel(e.target.value)} disabled={salvando}>
              <option value="">{modelo.imovel.obrigatorio ? 'Escolha…' : 'Nenhum / outro'}</option>
              {porPredio.map(([predio, lista]) => (
                <optgroup key={predio} label={predio}>
                  {lista.map((i) => (
                    <option key={i.unidade_id} value={i.unidade_id}>
                      {i.rotulo}
                      {i.status === 'vago' ? ' (vago)' : ''}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            {imovel && !imovel.endereco && <small className="ct-campo__dica">Este prédio ainda não tem endereço salvo: digite abaixo.</small>}
          </div>
        </fieldset>
      )}

      {grupos.map(([grupo, campos]) => (
        <fieldset key={grupo} className="ct-grupo">
          <legend>{grupo}</legend>
          <div className="ct-grade">{campos.map(campo)}</div>
        </fieldset>
      ))}

      {avisos.length > 0 && (
        <ul className="ct-avisos" aria-label="Atenção">
          {avisos.map((a) => (
            <li key={a.mensagem}>{a.mensagem}</li>
          ))}
        </ul>
      )}
      {tentou && bloqueios.some((b) => !b.campo) && (
        <ul className="ct-avisos ct-avisos--erro">
          {bloqueios.filter((b) => !b.campo).map((b) => (
            <li key={b.mensagem}>{b.mensagem}</li>
          ))}
        </ul>
      )}
      {erro && (
        <p className="erro" role="alert">
          {erro}
        </p>
      )}

      <div className="ct-acoes">
        {onCancelar && (
          <button type="button" className="btn btn--sec" onClick={onCancelar} disabled={salvando}>
            Cancelar
          </button>
        )}
        <button type="submit" className="btn" disabled={salvando}>
          {salvando ? 'Salvando…' : rotuloSalvar}
        </button>
      </div>
    </form>
  )
}
