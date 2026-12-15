// Estoque: tipos e regras puras (sem Supabase — testadas em tests/front/estoque.test.ts)

export const UNIDADES = ['un', 'pç', 'par', 'cx', 'pct', 'rolo', 'lata', 'saco', 'm', 'm²', 'kg', 'L'] as const
export type UnidadeEstoque = (typeof UNIDADES)[number]

export type ItemEstoque = {
  id: string
  nome: string
  unidade: UnidadeEstoque
  quantidade: number
  minimo: number | null
  local: string | null
  obs: string | null
  ativo: boolean
  atualizado_em: string
}

export type TipoMovimento = 'entrada' | 'uso' | 'ajuste'

export type MovimentoEstoque = {
  id: string
  item_id: string
  tipo: TipoMovimento
  quantidade: number
  saldo_apos: number
  os_id: string | null
  vistoria_id: string | null
  obs: string | null
  criado_por_nome: string | null
  criado_em: string
}

/** Uso lançado numa OS/vistoria, com o item junto (para a lista do bloco "Material do estoque"). */
export type UsoEstoque = MovimentoEstoque & { item: Pick<ItemEstoque, 'id' | 'nome' | 'unidade'> | null }

/** 3 → "3", 2.5 → "2,5", 0.25 → "0,25" */
export function qtd(n: number): string {
  return Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 2 })
}

/** "3 un", "2,5 m", "1 saco" */
export function qtdComUnidade(n: number, unidade: string): string {
  return `${qtd(n)} ${unidade}`
}

/** O que a pessoa digita ("2", "2,5", "1.5") → número com até 2 casas; NaN se inválido ou negativo. */
export function lerQuantidade(txt: string): number {
  const t = txt.trim().replace(/\s+/g, '')
  if (!/^\d+([.,]\d{1,2})?$/.test(t)) return NaN
  return Math.round(Number(t.replace(',', '.')) * 100) / 100
}

/** Saldo no mínimo ou abaixo dele (só quando o mínimo foi informado). */
export function estoqueBaixo(i: Pick<ItemEstoque, 'quantidade' | 'minimo'>): boolean {
  return i.minimo !== null && Number(i.quantidade) <= Number(i.minimo)
}

/** Ordem da lista: zerados e baixos primeiro, depois por nome. */
export function ordenarItens<T extends Pick<ItemEstoque, 'nome' | 'quantidade' | 'minimo'>>(itens: T[]): T[] {
  const peso = (i: T) => (Number(i.quantidade) === 0 ? 0 : estoqueBaixo(i) ? 1 : 2)
  return [...itens].sort((a, b) => peso(a) - peso(b) || a.nome.localeCompare(b.nome, 'pt-BR'))
}

/** Texto do movimento no histórico do item. */
export function descreverMovimento(m: Pick<MovimentoEstoque, 'tipo' | 'quantidade' | 'os_id' | 'vistoria_id' | 'obs'>, unidade: string): string {
  const q = qtdComUnidade(Math.abs(Number(m.quantidade)), unidade)
  if (m.tipo === 'entrada') return `Entrada de ${q}${m.obs ? ` · ${m.obs}` : ''}`
  if (m.tipo === 'uso') return `Usado ${q} ${m.os_id ? 'numa OS' : 'numa vistoria'}`
  return `Contagem: ${Number(m.quantidade) > 0 ? '+' : '−'}${q}${m.obs && m.obs !== 'Contagem' ? ` · ${m.obs}` : ''}`
}
