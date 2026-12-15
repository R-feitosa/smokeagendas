import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTemEstoque } from '../hooks/useTemEstoque'
import {
  desfazerUso,
  lerQuantidade,
  listarItens,
  listarUsos,
  qtdComUnidade,
  registrarUso,
  type Destino,
  type ItemEstoque,
  type UsoEstoque as Uso,
} from '../lib/estoque'

/**
 * "Material do estoque" dentro da OS ou da vistoria: o que foi usado sai do saldo na hora.
 * Só aparece para quem tem estoque (grupo do Saulo). Fechada a OS/vistoria, fica só a lista.
 */
export function UsoEstoque({ destino, travada }: { destino: Destino; travada: boolean }) {
  const acesso = useTemEstoque()
  const [usos, setUsos] = useState<Uso[] | null>(null)
  const [itens, setItens] = useState<ItemEstoque[]>([])
  const [itemId, setItemId] = useState('')
  const [texto, setTexto] = useState('1')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const ehOs = 'os_id' in destino
  const chave = ehOs ? destino.os_id : destino.vistoria_id

  const carregar = useCallback(async () => {
    try {
      const d: Destino = ehOs ? { os_id: chave } : { vistoria_id: chave }
      const [u, i] = await Promise.all([listarUsos(d), travada ? Promise.resolve([]) : listarItens()])
      setUsos(u)
      setItens(i)
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível carregar o material')
    }
  }, [ehOs, chave, travada])

  useEffect(() => {
    if (acesso) carregar()
  }, [acesso, carregar])

  if (!acesso || !usos) return null
  if (travada && usos.length === 0) return null

  const item = itens.find((i) => i.id === itemId)
  const q = lerQuantidade(texto)
  const falta = item && Number.isFinite(q) && q > item.quantidade
  const ok = !!item && Number.isFinite(q) && q > 0 && !falta

  async function usar() {
    if (!ok) return
    setOcupado(true)
    setErro(null)
    try {
      await registrarUso(item!.id, q, destino)
      setItemId('')
      setTexto('1')
      await carregar()
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível lançar')
    } finally {
      setOcupado(false)
    }
  }

  async function desfazer(u: Uso) {
    if (!window.confirm(`Tirar ${qtdComUnidade(u.quantidade, u.item?.unidade ?? '')} de ${u.item?.nome ?? 'item'}? Volta para o estoque.`)) return
    setOcupado(true)
    setErro(null)
    try {
      await desfazerUso(u.id)
      await carregar()
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível desfazer')
    } finally {
      setOcupado(false)
    }
  }

  const disponiveis = itens.filter((i) => i.quantidade > 0)

  return (
    <div className="os-basica__bloco uso-estoque">
      <strong>Material do estoque</strong>
      {usos.length > 0 ? (
        <ul className="uso-estoque__lista">
          {usos.map((u) => (
            <li key={u.id}>
              <span>
                {u.item?.nome ?? 'Item'} <small>{u.criado_por_nome ?? ''}</small>
              </span>
              <span className="uso-estoque__qtd">{qtdComUnidade(u.quantidade, u.item?.unidade ?? '')}</span>
              {!travada && (
                <button type="button" className="os-basica__tirar" aria-label={`Desfazer uso de ${u.item?.nome ?? 'item'}`} disabled={ocupado} onClick={() => desfazer(u)}>
                  ✕
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="vazio">Nada do estoque lançado.</p>
      )}

      {!travada &&
        (disponiveis.length === 0 ? (
          <p className="vazio">
            Estoque vazio. <Link to="/estoque">Cadastrar itens</Link>
          </p>
        ) : (
          <div className="uso-estoque__novo">
            <label>
              Item usado
              <select value={itemId} onChange={(e) => setItemId(e.target.value)} disabled={ocupado}>
                <option value="">Escolha…</option>
                {disponiveis.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.nome} — tem {qtdComUnidade(i.quantidade, i.unidade)}
                  </option>
                ))}
              </select>
            </label>
            <label className="uso-estoque__q">
              {item ? item.unidade : 'Qtd'}
              <input inputMode="decimal" value={texto} onChange={(e) => setTexto(e.target.value)} disabled={ocupado} aria-invalid={texto !== '' && (!Number.isFinite(q) || !!falta)} />
            </label>
            <button type="button" className="btn btn--sec" disabled={!ok || ocupado} onClick={usar}>
              {ocupado ? '…' : 'Usar'}
            </button>
          </div>
        ))}
      {falta && <p className="erro">Só tem {qtdComUnidade(item!.quantidade, item!.unidade)} no estoque.</p>}
      {erro && <p className="erro">{erro}</p>}
    </div>
  )
}
