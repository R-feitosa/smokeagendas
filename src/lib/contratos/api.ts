// Acesso ao banco da aba Contratos (moldes só leitura; contratos do grupo).
import { supabase } from '../supabase'
import type { Modelo, Valores } from './modelo'

export type ImovelContrato = {
  unidade_id: string
  predio_id: string
  predio_nome: string
  /** nome oficial nos contratos (ex.: Residencial Feitosa III); cai no nome do prédio */
  predio_documento: string
  categoria: 'locacao' | 'temporada'
  tipo_unidade: 'apartamento' | 'sala' | 'imovel'
  numero: string
  status: 'vago' | 'ocupado'
  endereco: string | null
  /** "Apto 29 · Feitosa 3", "Sala 204 · Connect Office", "Casa da Serra" */
  rotulo: string
}

export type Contrato = {
  id: string
  user_id: string
  criado_por_nome: string | null
  modelo_id: string | null
  modelo: Modelo
  unidade_id: string | null
  titulo: string
  valores: Valores
  enviado_em: string | null
  criado_em: string
  atualizado_em: string
}

export type ContratoResumo = Omit<Contrato, 'modelo' | 'valores'> & { modelo_nome: string }

const COLUNAS_MODELO = 'id, chave, nome, descricao, ordem, imovel, campos, corpo, regras'

export async function listarModelos(): Promise<Modelo[]> {
  const { data, error } = await supabase.from('contrato_modelos').select(COLUNAS_MODELO).order('ordem').order('nome')
  if (error) throw error
  return data as Modelo[]
}

const rotuloImovel = (tipo: string, numero: string, predio: string) =>
  tipo === 'imovel' ? predio : `${tipo === 'sala' ? 'Sala' : 'Apto'} ${numero} · ${predio}`

export async function listarImoveis(): Promise<ImovelContrato[]> {
  const [predios, unidades] = await Promise.all([
    supabase.from('predios').select('id, nome, nome_documento, categoria, tipo_unidade, endereco, ordem').order('ordem').order('nome'),
    supabase.from('unidades').select('id, predio_id, numero, status'),
  ])
  if (predios.error) throw predios.error
  if (unidades.error) throw unidades.error
  type P = { id: string; nome: string; nome_documento: string | null; categoria: 'locacao' | 'temporada'; tipo_unidade: 'apartamento' | 'sala' | 'imovel'; endereco: string | null }
  type U = { id: string; predio_id: string; numero: string; status: 'vago' | 'ocupado' }
  const ps = predios.data as P[]
  const ordem = new Map(ps.map((p, i) => [p.id, i]))
  return (unidades.data as U[])
    .filter((u) => ordem.has(u.predio_id))
    .map((u) => {
      const p = ps[ordem.get(u.predio_id)!]
      return {
        unidade_id: u.id,
        predio_id: p.id,
        predio_nome: p.nome,
        predio_documento: p.nome_documento?.trim() || p.nome,
        categoria: p.categoria,
        tipo_unidade: p.tipo_unidade,
        numero: u.numero,
        status: u.status,
        endereco: p.endereco,
        rotulo: rotuloImovel(p.tipo_unidade, u.numero, p.nome),
      }
    })
    .sort((a, b) => ordem.get(a.predio_id)! - ordem.get(b.predio_id)! || a.numero.localeCompare(b.numero, 'pt-BR', { numeric: true }))
}

/** imóveis que o molde aceita (por prédio ou categoria); sem restrição = todos */
export function imoveisDoModelo(m: Pick<Modelo, 'imovel'>, todos: ImovelContrato[]): ImovelContrato[] {
  const r = m.imovel
  if (!r) return []
  return todos.filter((i) => (!r.predios?.length || r.predios.includes(i.predio_nome)) && (!r.categorias?.length || r.categorias.includes(i.categoria)))
}

/** moldes que servem para um imóvel (atalho "Fazer contrato" na ficha da unidade) */
export function modelosDoImovel(modelos: Modelo[], i: ImovelContrato): Modelo[] {
  return modelos.filter((m) => imoveisDoModelo(m, [i]).length > 0)
}

export async function listarContratos(): Promise<ContratoResumo[]> {
  const { data, error } = await supabase
    .from('contratos')
    .select('id, user_id, criado_por_nome, modelo_id, unidade_id, titulo, enviado_em, criado_em, atualizado_em, modelo_nome:modelo->>nome')
    .order('criado_em', { ascending: false })
    .limit(300)
  if (error) throw error
  return data as unknown as ContratoResumo[]
}

export async function obterContrato(id: string): Promise<Contrato> {
  const { data, error } = await supabase.from('contratos').select('*').eq('id', id).single()
  if (error) throw error
  return data as Contrato
}

export async function criarContrato(c: { modelo: Modelo; unidade_id: string | null; titulo: string; valores: Valores }): Promise<Contrato> {
  const { data, error } = await supabase
    .from('contratos')
    .insert({ modelo_id: c.modelo.id, modelo: c.modelo, unidade_id: c.unidade_id, titulo: c.titulo, valores: c.valores })
    .select('*')
    .single()
  if (error) throw error
  return data as Contrato
}

export async function atualizarContrato(id: string, c: { unidade_id: string | null; titulo: string; valores: Valores }): Promise<Contrato> {
  const { data, error } = await supabase.from('contratos').update(c).eq('id', id).select('*').single()
  if (error) throw error
  return data as Contrato
}

export async function marcarEnviado(id: string): Promise<void> {
  const { error } = await supabase.from('contratos').update({ enviado_em: new Date().toISOString() }).eq('id', id)
  if (error) throw error
}

export async function excluirContrato(id: string): Promise<void> {
  const { error } = await supabase.from('contratos').delete().eq('id', id)
  if (error) throw error
}
