import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { IconeMais } from '../components/Icones'
import { SubAbasImoveis } from '../components/SubAbasImoveis'
import { useTemEstoque } from '../hooks/useTemEstoque'
import {
  ajustarContagem,
  criarItem,
  descreverMovimento,
  editarItem,
  estoqueBaixo,
  lerQuantidade,
  listarItens,
  listarMovimentos,
  ordenarItens,
  qtdComUnidade,
  registrarEntrada,
  tirarItem,
  UNIDADES,
  type ItemEstoque,
  type MovimentoEstoque,
  type UnidadeEstoque,
} from '../lib/estoque'

const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const dataHora = (iso: string) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

/** Aba Estoque (só o grupo do Saulo): o que tem, quanto tem e onde foi usado. */
export function Estoque() {
  const acesso = useTemEstoque()
  const [itens, setItens] = useState<ItemEstoque[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [busca, setBusca] = useState('')
  const [aberto, setAberto] = useState<ItemEstoque | 'novo' | null>(null)

  const carregar = useCallback(() => {
    listarItens()
      .then((l) => {
        setItens(l)
        setErro(null)
      })
      .catch((e) => setErro(e instanceof Error ? e.message : 'Não foi possível carregar o estoque'))
  }, [])

  useEffect(() => {
    if (acesso) carregar()
  }, [acesso, carregar])

  const lista = useMemo(() => {
    const q = semAcento(busca.trim())
    const base = ordenarItens(itens ?? [])
    return q ? base.filter((i) => semAcento(`${i.nome} ${i.local ?? ''}`).includes(q)) : base
  }, [itens, busca])

  if (acesso === false) return <Navigate to="/apartamentos" replace />
  if (acesso === null) return <p className="vazio">Carregando…</p>

  const baixos = (itens ?? []).filter((i) => estoqueBaixo(i) || i.quantidade === 0).length

  return (
    <section className="estoque">
      <SubAbasImoveis atual="estoque" />
      <div className="estoque__topo">
        <div>
          <h2>Estoque</h2>
          <p className="sub">
            {itens ? `${itens.length} ${itens.length === 1 ? 'item' : 'itens'}` : '…'}
            {baixos > 0 && <> · <span className="estoque__alerta">{baixos} acabando</span></>}
          </p>
        </div>
        <button type="button" className="btn btn--icone" onClick={() => setAberto('novo')}>
          <IconeMais /> Item
        </button>
      </div>
      <p className="sub">O que for usado numa OS ou vistoria sai do saldo sozinho: lance em “Material do estoque” na própria OS/vistoria.</p>

      {erro && <p className="erro">{erro}</p>}
      {itens && itens.length > 6 && (
        <input className="busca" type="search" placeholder="Buscar item ou local" value={busca} onChange={(e) => setBusca(e.target.value)} />
      )}
      {!itens && !erro && <p className="vazio">Carregando…</p>}
      {itens && itens.length === 0 && <p className="vazio">Nenhum item ainda. Toque em “+ Item” para cadastrar o primeiro.</p>}

      <ul className="estoque__lista">
        {lista.map((i) => {
          const zerado = i.quantidade === 0
          const baixo = !zerado && estoqueBaixo(i)
          return (
            <li key={i.id}>
              <button type="button" className="estoque__item" onClick={() => setAberto(i)}>
                <span className="estoque__nome">
                  <strong>{i.nome}</strong>
                  {i.local && <small>{i.local}</small>}
                </span>
                <span className={`estoque__saldo ${zerado ? 'estoque__saldo--zero' : baixo ? 'estoque__saldo--baixo' : ''}`}>
                  {qtdComUnidade(i.quantidade, i.unidade)}
                  {(zerado || baixo) && <small>{zerado ? 'acabou' : 'baixo'}</small>}
                </span>
              </button>
            </li>
          )
        })}
      </ul>

      {aberto && (
        <FolhaItem
          item={aberto === 'novo' ? null : aberto}
          onMudou={carregar}
          onFechar={() => setAberto(null)}
        />
      )}
    </section>
  )
}

type Modo = 'ver' | 'entrada' | 'contagem' | 'editar'
const TEMPO_SAIDA = 190

/** Folha do item: cadastrar, dar entrada, contar, editar, tirar e ver o histórico. */
function FolhaItem({ item, onMudou, onFechar }: { item: ItemEstoque | null; onMudou: () => void; onFechar: () => void }) {
  const dlg = useRef<HTMLDialogElement>(null)
  const saida = useRef<number>()
  const [saindo, setSaindo] = useState(false)
  const [modo, setModo] = useState<Modo>(item ? 'ver' : 'editar')
  const [atual, setAtual] = useState<ItemEstoque | null>(item)
  const [movs, setMovs] = useState<MovimentoEstoque[] | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  useLayoutEffect(() => {
    const d = dlg.current
    if (d && !d.open) d.showModal()
  }, [])
  useEffect(() => () => window.clearTimeout(saida.current), [])
  useEffect(() => {
    if (atual) listarMovimentos(atual.id).then(setMovs).catch(() => setMovs([]))
  }, [atual])

  function fechar() {
    if (saindo) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return dlg.current?.close()
    setSaindo(true)
    saida.current = window.setTimeout(() => dlg.current?.close(), TEMPO_SAIDA)
  }

  async function executar(acao: () => Promise<ItemEstoque | null | void>, depois: 'fechar' | 'ver') {
    setOcupado(true)
    setErro(null)
    try {
      const novo = await acao()
      onMudou()
      if (depois === 'fechar') return fechar()
      if (novo) setAtual(novo)
      setModo('ver')
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível salvar')
    } finally {
      setOcupado(false)
    }
  }

  /** relê o item depois de um movimento (o saldo vem do banco) */
  async function recarregarItem(): Promise<ItemEstoque | null> {
    const l = await listarItens()
    return l.find((i) => i.id === atual!.id) ?? null
  }

  return (
    <dialog
      ref={dlg}
      className={`folha ${saindo ? 'folha--saindo' : ''}`}
      aria-labelledby="estoque-folha-titulo"
      onClose={onFechar}
      onCancel={(e) => {
        e.preventDefault()
        if (!ocupado) fechar()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !ocupado) fechar()
      }}
    >
      <div className="folha__corpo">
        <span className="folha__alca" aria-hidden="true" />
        <p className="folha__predio">Estoque</p>
        <h2 className="folha__titulo" id="estoque-folha-titulo">
          {atual ? atual.nome : 'Novo item'}
        </h2>
        {atual && (
          <p className="folha__status">
            Tem <strong>{qtdComUnidade(atual.quantidade, atual.unidade)}</strong>
            {atual.minimo !== null && <> · mínimo {qtdComUnidade(atual.minimo, atual.unidade)}</>}
            {atual.local && <> · {atual.local}</>}
          </p>
        )}
        {erro && <p className="erro">{erro}</p>}

        {modo === 'ver' && atual && (
          <>
            <div className="estoque__acoes">
              <button type="button" className="btn" onClick={() => setModo('entrada')}>
                Entrada
              </button>
              <button type="button" className="btn btn--sec" onClick={() => setModo('contagem')}>
                Contei
              </button>
              <button type="button" className="btn btn--sec" onClick={() => setModo('editar')}>
                Editar
              </button>
            </div>
            <h3 className="estoque__hist-titulo">Histórico</h3>
            {!movs && <p className="vazio">Carregando…</p>}
            {movs && movs.length === 0 && <p className="vazio">Sem movimento ainda.</p>}
            {movs && movs.length > 0 && (
              <ul className="estoque__hist">
                {movs.map((m) => (
                  <li key={m.id} className={`estoque__mov estoque__mov--${m.tipo}`}>
                    <span>
                      {descreverMovimento(m, atual.unidade)}
                      {m.os_id && (
                        <>
                          {' '}
                          · <Link to={`/os/${m.os_id}`}>ver OS</Link>
                        </>
                      )}
                      {m.vistoria_id && (
                        <>
                          {' '}
                          · <Link to={`/vistorias/${m.vistoria_id}`}>ver vistoria</Link>
                        </>
                      )}
                    </span>
                    <small>
                      {dataHora(m.criado_em)}
                      {m.criado_por_nome && ` · ${m.criado_por_nome}`} · saldo {qtdComUnidade(m.saldo_apos, atual.unidade)}
                    </small>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}

        {modo === 'entrada' && atual && (
          <FormQuantidade
            rotulo={`Quanto chegou (${atual.unidade})`}
            comObs
            botao="Somar ao estoque"
            ocupado={ocupado}
            onCancelar={() => setModo('ver')}
            onSalvar={(q, obs) => executar(async () => {
              await registrarEntrada(atual.id, q, obs)
              return recarregarItem()
            }, 'ver')}
          />
        )}

        {modo === 'contagem' && atual && (
          <FormQuantidade
            rotulo={`Quanto tem agora, contando (${atual.unidade})`}
            dica="O saldo passa a ser o que você contou; a diferença fica no histórico."
            aceitaZero
            botao="Corrigir saldo"
            ocupado={ocupado}
            onCancelar={() => setModo('ver')}
            onSalvar={(q) => executar(async () => {
              await ajustarContagem(atual, q)
              return recarregarItem()
            }, 'ver')}
          />
        )}

        {modo === 'editar' && (
          <FormItem
            item={atual}
            ocupado={ocupado}
            onCancelar={atual ? () => setModo('ver') : fechar}
            onSalvar={(campos, saldo) =>
              executar(async () => {
                if (!atual) return criarItem(campos, saldo)
                await editarItem(atual.id, campos)
                return { ...atual, ...campos }
              }, atual ? 'ver' : 'fechar')
            }
            onTirar={
              atual
                ? () => {
                    if (!window.confirm(`Tirar “${atual.nome}” do estoque? O histórico continua guardado.`)) return
                    executar(() => tirarItem(atual.id), 'fechar')
                  }
                : undefined
            }
          />
        )}
      </div>
    </dialog>
  )
}

function FormQuantidade({
  rotulo, dica, comObs = false, aceitaZero = false, botao, ocupado, onCancelar, onSalvar,
}: {
  rotulo: string
  dica?: string
  comObs?: boolean
  aceitaZero?: boolean
  botao: string
  ocupado: boolean
  onCancelar: () => void
  onSalvar: (q: number, obs: string | null) => void
}) {
  const [texto, setTexto] = useState('')
  const [obs, setObs] = useState('')
  const q = lerQuantidade(texto)
  const ok = Number.isFinite(q) && (aceitaZero ? q >= 0 : q > 0)
  return (
    <form
      className="form"
      onSubmit={(e: FormEvent) => {
        e.preventDefault()
        if (ok) onSalvar(q, obs.trim() || null)
      }}
    >
      <label>
        {rotulo}
        <input autoFocus inputMode="decimal" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="0" aria-invalid={texto !== '' && !ok} />
        {dica && <small>{dica}</small>}
      </label>
      {comObs && (
        <label>
          De onde veio <small>(opcional)</small>
          <input value={obs} onChange={(e) => setObs(e.target.value)} maxLength={300} placeholder="Ex.: compra na loja X" />
        </label>
      )}
      <div className="form__acoes">
        <button type="button" className="btn btn--sec" onClick={onCancelar} disabled={ocupado}>
          Voltar
        </button>
        <button type="submit" className="btn" disabled={!ok || ocupado}>
          {ocupado ? 'Salvando…' : botao}
        </button>
      </div>
    </form>
  )
}

function FormItem({
  item, ocupado, onCancelar, onSalvar, onTirar,
}: {
  item: ItemEstoque | null
  ocupado: boolean
  onCancelar: () => void
  onSalvar: (campos: Pick<ItemEstoque, 'nome' | 'unidade' | 'minimo' | 'local' | 'obs'>, saldoInicial: number) => void
  onTirar?: () => void
}) {
  const [nome, setNome] = useState(item?.nome ?? '')
  const [unidade, setUnidade] = useState<UnidadeEstoque>(item?.unidade ?? 'un')
  const [saldo, setSaldo] = useState('')
  const [minimo, setMinimo] = useState(item?.minimo != null ? String(item.minimo).replace('.', ',') : '')
  const [local, setLocal] = useState(item?.local ?? '')

  const saldoN = saldo.trim() ? lerQuantidade(saldo) : 0
  const minimoN = minimo.trim() ? lerQuantidade(minimo) : null
  const ok = nome.trim().length > 0 && Number.isFinite(saldoN) && (minimoN === null || Number.isFinite(minimoN))

  return (
    <form
      className="form"
      onSubmit={(e: FormEvent) => {
        e.preventDefault()
        if (ok) onSalvar({ nome: nome.trim(), unidade, minimo: minimoN, local: local.trim() || null, obs: item?.obs ?? null }, saldoN)
      }}
    >
      <label>
        Nome do item
        <input autoFocus={!item} value={nome} onChange={(e) => setNome(e.target.value)} maxLength={120} placeholder="Ex.: Lâmpada LED 9W" />
      </label>
      <div className="estoque__duas">
        <label>
          Unidade
          <select value={unidade} onChange={(e) => setUnidade(e.target.value as UnidadeEstoque)}>
            {UNIDADES.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </label>
        {!item && (
          <label>
            Quanto tem hoje
            <input inputMode="decimal" value={saldo} onChange={(e) => setSaldo(e.target.value)} placeholder="0" aria-invalid={!Number.isFinite(saldoN)} />
          </label>
        )}
        <label>
          Avisar com <small>(opcional)</small>
          <input inputMode="decimal" value={minimo} onChange={(e) => setMinimo(e.target.value)} placeholder="mínimo" aria-invalid={minimoN !== null && !Number.isFinite(minimoN)} />
        </label>
      </div>
      <label>
        Onde fica <small>(opcional)</small>
        <input value={local} onChange={(e) => setLocal(e.target.value)} maxLength={120} placeholder="Ex.: depósito, prateleira 2" />
      </label>
      <div className="form__acoes">
        <button type="button" className="btn btn--sec" onClick={onCancelar} disabled={ocupado}>
          {item ? 'Voltar' : 'Cancelar'}
        </button>
        <button type="submit" className="btn" disabled={!ok || ocupado}>
          {ocupado ? 'Salvando…' : item ? 'Salvar' : 'Cadastrar'}
        </button>
      </div>
      {onTirar && (
        <button type="button" className="estoque__tirar" onClick={onTirar} disabled={ocupado}>
          Tirar este item do estoque
        </button>
      )}
    </form>
  )
}
