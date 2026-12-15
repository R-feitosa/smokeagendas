import { supabase } from './supabase'

/** Estoque da Feitosa Imóveis (migration 0025): itens, saldo e o que foi usado em OS/vistoria. */

export * from './estoqueRegras'
import type { ItemEstoque, MovimentoEstoque, TipoMovimento, UsoEstoque } from './estoqueRegras'

/** A mensagem do banco quando é regra de negócio (estoque insuficiente, OS fechada…); senão a padrão. */
function erroLegivel(e: { message?: string; code?: string } | null, padrao: string): Error {
  const msg = e?.message ?? ''
  if (/estoque_itens_nome_uq|duplicate key/.test(msg)) return new Error('Já existe um item com esse nome no estoque')
  if (/^(Estoque insuficiente|Esta (OS|vistoria)|O item|Você não|Entrada e ajuste|O saldo)/.test(msg)) return new Error(msg)
  return new Error(padrao)
}

// ---------- acesso ----------

let acessoCache: Promise<boolean> | null = null

/** Este login usa o estoque? (só o grupo do Saulo). Guardado durante a sessão do app. */
export function temEstoque(): Promise<boolean> {
  acessoCache ??= Promise.resolve(supabase.rpc('estoque_dono'))
    .then(({ data, error }) => !error && !!data)
    .catch(() => false)
  return acessoCache
}

/** Ao sair/trocar de login. */
export function esquecerAcessoEstoque() {
  acessoCache = null
}

// ---------- itens ----------

export async function listarItens(): Promise<ItemEstoque[]> {
  const { data, error } = await supabase.from('estoque_itens').select('*').eq('ativo', true).order('nome').limit(1000)
  if (error) throw erroLegivel(error, 'Não foi possível carregar o estoque')
  return (data as ItemEstoque[]).map((i) => ({ ...i, quantidade: Number(i.quantidade), minimo: i.minimo === null ? null : Number(i.minimo) }))
}

export type CamposItem = Pick<ItemEstoque, 'nome' | 'unidade' | 'minimo' | 'local' | 'obs'>

/** Cadastra o item; se veio saldo inicial, lança como entrada "Saldo inicial" (o histórico começa certo). */
export async function criarItem(campos: CamposItem, saldoInicial: number): Promise<ItemEstoque> {
  const { data, error } = await supabase.from('estoque_itens').insert(campos).select('*').single()
  if (error) throw erroLegivel(error, 'Não foi possível cadastrar o item')
  const item = data as ItemEstoque
  if (saldoInicial > 0) await lancar({ item_id: item.id, tipo: 'entrada', quantidade: saldoInicial, obs: 'Saldo inicial' })
  return { ...item, quantidade: saldoInicial }
}

export async function editarItem(id: string, campos: Partial<CamposItem>): Promise<void> {
  const { error } = await supabase.from('estoque_itens').update(campos).eq('id', id)
  if (error) throw erroLegivel(error, 'Não foi possível salvar o item')
}

/** Tira da lista (o histórico continua no banco). */
export async function tirarItem(id: string): Promise<void> {
  const { error } = await supabase.from('estoque_itens').update({ ativo: false }).eq('id', id)
  if (error) throw erroLegivel(error, 'Não foi possível tirar o item')
}

// ---------- movimentos ----------

type NovoMovimento = { item_id: string; tipo: TipoMovimento; quantidade: number; os_id?: string; vistoria_id?: string; obs?: string | null }

async function lancar(m: NovoMovimento): Promise<void> {
  const { error } = await supabase.from('estoque_movimentos').insert(m)
  if (error) throw erroLegivel(error, 'Não foi possível lançar no estoque')
}

export const registrarEntrada = (itemId: string, quantidade: number, obs: string | null) =>
  lancar({ item_id: itemId, tipo: 'entrada', quantidade, obs: obs?.trim() || null })

/** Contagem: a pessoa diz quanto TEM; o banco recebe a diferença. */
export async function ajustarContagem(item: Pick<ItemEstoque, 'id' | 'quantidade'>, contado: number): Promise<void> {
  const delta = Math.round((contado - Number(item.quantidade)) * 100) / 100
  if (delta === 0) return
  await lancar({ item_id: item.id, tipo: 'ajuste', quantidade: delta, obs: 'Contagem' })
}

export async function listarMovimentos(itemId: string): Promise<MovimentoEstoque[]> {
  const { data, error } = await supabase
    .from('estoque_movimentos')
    .select('*')
    .eq('item_id', itemId)
    .order('criado_em', { ascending: false })
    .limit(200)
  if (error) throw erroLegivel(error, 'Não foi possível carregar o histórico')
  return data as MovimentoEstoque[]
}

export type Destino = { os_id: string } | { vistoria_id: string }

export async function listarUsos(destino: Destino): Promise<UsoEstoque[]> {
  const [campo, valor] = 'os_id' in destino ? ['os_id', destino.os_id] : ['vistoria_id', destino.vistoria_id]
  const { data, error } = await supabase
    .from('estoque_movimentos')
    .select('*, item:estoque_itens(id, nome, unidade)')
    .eq('tipo', 'uso')
    .eq(campo, valor)
    .order('criado_em')
  if (error) throw erroLegivel(error, 'Não foi possível carregar o material usado')
  return data as UsoEstoque[]
}

/** Usou material: baixa automática do saldo (o banco recusa se não houver o bastante). */
export const registrarUso = (itemId: string, quantidade: number, destino: Destino) =>
  lancar({ item_id: itemId, tipo: 'uso', quantidade, ...destino })

/** Tira o lançamento e devolve a quantidade ao estoque. */
export async function desfazerUso(id: string): Promise<void> {
  const { error } = await supabase.from('estoque_movimentos').delete().eq('id', id)
  if (error) throw erroLegivel(error, 'Não foi possível desfazer')
}
