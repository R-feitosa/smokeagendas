import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { SubAbasServicos } from '../../components/SubAbasServicos'
import { brl, exportarCsv, listarOS } from '../../lib/os'
import type { OrdemServico } from '../../lib/types'
import { IconeBaixar, IconeMais, IconeMoeda, IconePessoa, IconePredio } from '../../components/Icones'

const data = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '—')
const mesAno = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })

/**
 * Lista de OS em duas partes:
 *   Abertas — o que falta resolver (abrir nova OS daqui).
 *   Arquivo — OS resolvidas, só para registro/consulta (agrupadas por mês, com busca e planilha).
 */
export function OsLista() {
  const [params, setParams] = useSearchParams()
  const ver = params.get('ver') === 'arquivo' ? 'arquivo' : 'abertas'
  const [lista, setLista] = useState<OrdemServico[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [busca, setBusca] = useState('')
  const [imovel, setImovel] = useState('') // filtro do Arquivo por apartamento (rótulo)

  useEffect(() => {
    listarOS()
      .then(setLista)
      .catch((e) => setErro(e.message))
  }, [])

  const abertas = useMemo(
    () => (lista ?? []).filter((o) => o.status !== 'concluida' && o.status !== 'cancelada'),
    [lista],
  )
  const arquivo = useMemo(() => {
    const q = busca.trim().toLowerCase()
    return (lista ?? [])
      .filter((o) => o.status === 'concluida')
      .filter((o) => !imovel || (imovel === '-' ? !o.unidade_rotulo : o.unidade_rotulo === imovel))
      .filter((o) => !q || [o.numero, o.problema, o.tecnico, o.observacoes, o.unidade_rotulo].some((c) => c?.toLowerCase().includes(q)))
      .sort((a, b) => (b.concluida_em ?? '').localeCompare(a.concluida_em ?? ''))
  }, [lista, busca, imovel])

  // apartamentos que aparecem no Arquivo (para o filtro)
  const imoveisDoArquivo = useMemo(
    () => [...new Set((lista ?? []).filter((o) => o.status === 'concluida' && o.unidade_rotulo).map((o) => o.unidade_rotulo!))].sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true })),
    [lista],
  )

  // arquivo agrupado por mês de fechamento
  const porMes = useMemo(() => {
    const g = new Map<string, OrdemServico[]>()
    for (const o of arquivo) {
      const k = mesAno(o.concluida_em ?? o.aberta_em)
      g.set(k, [...(g.get(k) ?? []), o])
    }
    return [...g.entries()]
  }, [arquivo])

  const card = (o: OrdemServico) => (
    <li key={o.id}>
      <Link to={`/os/${o.id}`} className="card card--link">
        <div className="card__corpo">
          <div className="os__topo">
            <strong>{o.numero}</strong>
            {o.status === 'concluida' ? (
              <span className="status status--concluida">Resolvida {data(o.concluida_em)}</span>
            ) : (
              <span className="status status--aberta">Aberta {data(o.aberta_em)}</span>
            )}
          </div>
          <p>{o.problema}</p>
          <small className="os-meta">
            {o.unidade_rotulo && (
              <span>
                <IconePredio /> {o.unidade_rotulo}
              </span>
            )}
            {o.tecnico && (
              <span>
                <IconePessoa /> {o.tecnico}
              </span>
            )}
            {o.status === 'concluida' && o.teve_gasto != null && (
              <span>
                <IconeMoeda /> {o.teve_gasto ? brl(Number(o.gasto_total)) : 'sem gasto'}
              </span>
            )}
          </small>
        </div>
      </Link>
    </li>
  )

  return (
    <section>
      <SubAbasServicos atual="os" />
      <div className="titulo-acao">
        <h2>Ordens de Serviço</h2>
        <Link to="/os/nova" className="btn btn--peq btn--icone">
          <IconeMais /> Nova OS
        </Link>
      </div>

      <div className="chips" role="tablist">
        <button role="tab" aria-selected={ver === 'abertas'} className={`chip ${ver === 'abertas' ? 'chip--on' : ''}`} onClick={() => setParams({})}>
          Abertas{lista ? ` (${abertas.length})` : ''}
        </button>
        <button role="tab" aria-selected={ver === 'arquivo'} className={`chip ${ver === 'arquivo' ? 'chip--on' : ''}`} onClick={() => setParams({ ver: 'arquivo' })}>
          Arquivo{lista ? ` (${(lista ?? []).filter((o) => o.status === 'concluida').length})` : ''}
        </button>
      </div>

      {!lista && !erro && <p>Carregando…</p>}
      {erro && <p className="erro">{erro}</p>}

      {lista && ver === 'abertas' && (
        <>
          {abertas.length === 0 && <p className="vazio">Nenhuma OS aberta. Toque em Nova OS para registrar um problema.</p>}
          <ul className="lista">{abertas.map(card)}</ul>
        </>
      )}

      {lista && ver === 'arquivo' && (
        <>
          <p className="sub os__datas">OS resolvidas, guardadas para registro. Não podem mais ser alteradas.</p>
          <input
            className="busca"
            type="search"
            placeholder="Buscar nº, problema, responsável, apartamento…"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
          {imoveisDoArquivo.length > 0 && (
            <select className="busca" value={imovel} onChange={(e) => setImovel(e.target.value)} aria-label="Filtrar por apartamento">
              <option value="">Todos os apartamentos</option>
              {imoveisDoArquivo.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
              <option value="-">Sem apartamento</option>
            </select>
          )}
          {arquivo.length === 0 && <p className="vazio">{busca || imovel ? 'Nada encontrado.' : 'Nenhuma OS resolvida ainda.'}</p>}
          {porMes.map(([mes, os]) => (
            <div key={mes}>
              <h3 className="painel__secao">
                {mes} · {os.length}
                {os.some((o) => o.teve_gasto) && <span>gasto {brl(os.reduce((t, o) => t + Number(o.gasto_total ?? 0), 0))}</span>}
              </h3>
              <ul className="lista">{os.map(card)}</ul>
            </div>
          ))}
          {arquivo.length > 0 && (
            <button className="btn btn--sec btn--bloco" onClick={() => exportarCsv(arquivo)}>
              <IconeBaixar /> Baixar planilha do arquivo ({arquivo.length} OS)
            </button>
          )}
        </>
      )}
    </section>
  )
}
