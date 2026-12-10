import { ordenarUnidades } from './apartamentos'
import { supabase } from './supabase'
import type { Evento, Predio, Rascunho, StatusUnidade, Unidade } from './types'
import { MODELO_BASICA, type TipoVistoria, type Vistoria } from './vistoria'

/** Envia o áudio para a Edge Function e recebe o rascunho (nada é salvo ainda). */
export async function processarAudio(blob: Blob): Promise<Rascunho> {
  const form = new FormData()
  form.append('audio', blob, blob.type.includes('mp4') ? 'audio.m4a' : 'audio.webm')
  // o servidor usa o próprio relógio; só o fuso vem do aparelho
  form.append('tz', Intl.DateTimeFormat().resolvedOptions().timeZone)

  const { data, error } = await supabase.functions.invoke('agenda-process-audio', { body: form })
  if (error) throw new Error('Não foi possível processar o áudio')
  if (data?.erro) throw new Error(data.erro)
  return data as Rascunho
}

export async function listarEventos(de: Date, ate: Date): Promise<Evento[]> {
  const { data, error } = await supabase
    .from('eventos')
    .select('*')
    .gte('inicio', de.toISOString())
    .lt('inicio', ate.toISOString())
    .neq('status', 'cancelado')
    .order('inicio')
  if (error) throw error
  return data as Evento[]
}

type Projecao = Pick<Evento, 'serie_id' | 'ocorrencia_n' | 'inicio' | 'fim' | 'titulo' | 'descricao' | 'lembrar_min_antes' | 'recorrencia' | 'responsavel' | 'tipo'>

/**
 * Repetições futuras ainda não gravadas (o servidor grava só 7 dias à frente).
 * Calculadas no banco com a mesma regra do gerador (agenda.projetar_ocorrencias).
 * Se falhar, o calendário segue só com o que está gravado.
 */
export async function listarPrevistas(de: Date, ate: Date): Promise<Evento[]> {
  const { data, error } = await supabase.rpc('projetar_ocorrencias', { p_de: de.toISOString(), p_ate: ate.toISOString() })
  if (error) {
    console.warn('projeção de repetições indisponível:', error.message)
    return []
  }
  return (data as Projecao[]).map((p) => ({
    ...p,
    responsavel: p.responsavel ?? null,
    tipo: p.tipo ?? 'compromisso',
    id: `prevista-${p.serie_id}-${p.ocorrencia_n}`,
    user_id: '',
    adiar_ate: null,
    lembrete_enviado_em: null,
    status: 'pendente',
    transcricao: null,
    lembretes_enviados: 0,
    prevista: true,
  }))
}

/** Eventos do auditório daqui para frente (card da Visão geral), o mais próximo primeiro */
export async function listarProximosAuditorio(limite = 50): Promise<Evento[]> {
  const { data, error } = await supabase
    .from('eventos')
    .select('*')
    .eq('tipo', 'auditorio')
    .eq('status', 'pendente')
    .gte('inicio', new Date().toISOString())
    .order('inicio')
    .limit(limite)
  if (error) throw error
  return data as Evento[]
}

/** Eventos do auditório que começam entre `de` e `ate` (para checar choque de horário) */
export async function listarAuditorioEntre(de: Date, ate: Date): Promise<Evento[]> {
  const { data, error } = await supabase
    .from('eventos')
    .select('*')
    .eq('tipo', 'auditorio')
    .eq('status', 'pendente')
    .gte('inicio', de.toISOString())
    .lt('inicio', ate.toISOString())
    .order('inicio')
  if (error) throw error
  return data as Evento[]
}

export async function criarEvento(r: Rascunho): Promise<void> {
  const { error } = await supabase.from('eventos').insert({
    titulo: r.titulo,
    descricao: r.descricao,
    inicio: r.inicio,
    fim: r.fim,
    lembrar_min_antes: r.lembrar_min_antes,
    recorrencia: r.recorrencia,
    transcricao: r.transcricao,
    responsavel: r.responsavel ?? null,
    tipo: r.tipo ?? 'compromisso',
  })
  if (error) throw error
}

export type CamposEvento = Partial<Pick<Evento, 'titulo' | 'descricao' | 'inicio' | 'fim' | 'lembrar_min_antes' | 'responsavel' | 'tipo'>>

/**
 * Edita um compromisso já salvo (corrigir o que a IA entendeu errado ou remarcar).
 * Mudou o horário ou a antecedência: o banco rearma o aviso sozinho (agenda.rearmar_lembrete).
 * Numa repetição, mexe só nesta ocorrência; as próximas seguem a regra da série.
 */
export async function editarEvento(id: string, campos: CamposEvento): Promise<Evento> {
  const { data, error } = await supabase.from('eventos').update(campos).eq('id', id).select('*').single()
  if (error) throw error
  return data as Evento
}

export async function concluirEvento(id: string): Promise<void> {
  const { error } = await supabase.from('eventos').update({ status: 'concluido' }).eq('id', id)
  if (error) throw error
}

export async function excluirEvento(id: string): Promise<void> {
  const { error } = await supabase.from('eventos').update({ status: 'cancelado' }).eq('id', id)
  if (error) throw error
}

/** Adiar: o lembrete volta a disparar daqui a `min` minutos */
export async function adiarLembrete(id: string, min = 10): Promise<void> {
  const { error } = await supabase
    .from('eventos')
    .update({
      adiar_ate: new Date(Date.now() + min * 60_000).toISOString(),
      lembrete_enviado_em: null,
    })
    .eq('id', id)
  if (error) throw error
}

/**
 * Encerra a série recorrente DEPOIS desta ocorrência: cancela as futuras
 * pendentes e para de gerar novas. Devolve quantas foram canceladas.
 * (Excluir uma ocorrência isolada não encerra a série — use excluirEvento.)
 */
export async function encerrarSerie(eventoId: string): Promise<number> {
  const { data, error } = await supabase.rpc('encerrar_serie', { p_evento_id: eventoId })
  if (error) throw error
  return data as number
}

// ---- aba Apartamentos ----

const COLUNAS_UNIDADE = 'id, predio_id, numero, status, status_desde, atualizado_em, atualizado_por_nome'

/** Prédios (na ordem cadastrada) com as unidades em ordem de porta. Dados do escritório: todos os habilitados veem o mesmo. */
export async function listarPredios(): Promise<Predio[]> {
  const [predios, unidades, sessao, grupo] = await Promise.all([
    supabase.from('predios').select('id, nome, tipo_unidade, categoria, ordem, editavel_por, editavel_por_nome').order('ordem').order('nome'),
    supabase.from('unidades').select(COLUNAS_UNIDADE),
    supabase.auth.getSession(),
    // logins que dividem a agenda comigo (0022); se falhar, vale só o meu
    supabase.rpc('meu_grupo'),
  ])
  const eu = sessao.data.session?.user.id
  const meus = new Set<string>([...(eu ? [eu] : []), ...((grupo.data as string[] | null) ?? [])])
  if (predios.error) throw predios.error
  if (unidades.error) throw unidades.error

  const porPredio = new Map<string, Unidade[]>()
  for (const u of unidades.data as Unidade[]) porPredio.set(u.predio_id, [...(porPredio.get(u.predio_id) ?? []), u])
  type Linha = Omit<Predio, 'unidades' | 'pode_alterar'> & { editavel_por: string | null }
  // a trava de verdade é a policy do banco (0009); isto só evita oferecer o que vai ser recusado
  return (predios.data as Linha[]).map(({ editavel_por, ...p }) => ({
    ...p,
    pode_alterar: !editavel_por || meus.has(editavel_por),
    unidades: ordenarUnidades(porPredio.get(p.id) ?? []),
  }))
}

/**
 * Marca a unidade como vaga ou ocupada e devolve a linha já carimbada pelo banco
 * (desde quando / por quem). Falha se a unidade não existir ou o usuário não for habilitado.
 */
export async function mudarStatusUnidade(id: string, status: StatusUnidade): Promise<Unidade> {
  const { data, error } = await supabase.from('unidades').update({ status }).eq('id', id).select(COLUNAS_UNIDADE).single()
  if (error) throw error
  return data as Unidade
}

/** true quando o servidor ainda não tem as tabelas da aba (migration 0007 não aplicada) */
export function semTabelasDeApartamentos(erro: unknown): boolean {
  const codigo = (erro as { code?: string } | null)?.code
  return codigo === 'PGRST205' || codigo === '42P01'
}

/** Nome do próprio perfil (agenda.perfis), para a saudação do painel */
export async function meuNome(): Promise<string | null> {
  const { data, error } = await supabase.from('perfis').select('nome').maybeSingle()
  if (error) throw error
  return (data?.nome as string | null | undefined)?.trim() || null
}

// ---- vistoria de saída (migration 0010) ----

/** Vistoria com o nome da unidade para listas e cabeçalho */
export type VistoriaComUnidade = Vistoria & { predio_nome: string; numero: string; tipo_unidade: 'apartamento' | 'sala' | 'imovel' }

const COLUNAS_VISTORIA = '*, unidades(numero, predios(nome, tipo_unidade))'

type LinhaVistoria = Vistoria & { unidades: { numero: string; predios: { nome: string; tipo_unidade: VistoriaComUnidade['tipo_unidade'] } } | null }
function achatar(v: LinhaVistoria): VistoriaComUnidade {
  const { unidades, ...resto } = v
  return { ...resto, numero: unidades?.numero ?? '?', predio_nome: unidades?.predios.nome ?? '?', tipo_unidade: unidades?.predios.tipo_unidade ?? 'apartamento' }
}

/** Em andamento primeiro (mais antigas no topo: estão esperando há mais tempo), depois as concluídas */
export async function listarVistorias(): Promise<VistoriaComUnidade[]> {
  const { data, error } = await supabase.from('vistorias').select(COLUNAS_VISTORIA).order('criada_em', { ascending: false }).limit(200)
  if (error) throw error
  const todas = (data as LinhaVistoria[]).map(achatar)
  const abertas = todas.filter((v) => v.status !== 'concluida').reverse()
  return [...abertas, ...todas.filter((v) => v.status === 'concluida')]
}

export async function obterVistoria(id: string): Promise<VistoriaComUnidade> {
  const { data, error } = await supabase.from('vistorias').select(COLUNAS_VISTORIA).eq('id', id).single()
  if (error) throw error
  return achatar(data as LinhaVistoria)
}

/** A vistoria aberta da unidade (criada ao vagar), se houver */
export async function vistoriaAbertaDaUnidade(unidadeId: string): Promise<string | null> {
  const { data, error } = await supabase.from('vistorias').select('id').eq('unidade_id', unidadeId).eq('status', 'em_andamento').maybeSingle()
  if (error) throw error
  return (data?.id as string | undefined) ?? null
}

/** Para unidade que já estava vaga antes da vistoria existir no app */
export async function iniciarVistoria(unidadeId: string): Promise<string> {
  const { data, error } = await supabase.from('vistorias').insert({ unidade_id: unidadeId }).select('id').single()
  if (error) throw error
  return data.id as string
}

/** Vistoria básica (0018): em qualquer imóvel, vago ou ocupado; sem o checklist item a item */
export async function iniciarVistoriaBasica(unidadeId: string, tipo: TipoVistoria): Promise<string> {
  const { data, error } = await supabase.from('vistorias').insert({ unidade_id: unidadeId, modelo: MODELO_BASICA, tipo }).select('id').single()
  if (error) throw error
  return data.id as string
}

export type CamposVistoria = Partial<
  Pick<Vistoria, 'locatario' | 'data_vistoria' | 'cidade' | 'locador' | 'respostas' | 'operacional' | 'pendencias' | 'estado_geral' | 'tipo'>
>

export async function salvarVistoria(id: string, campos: CamposVistoria): Promise<void> {
  const { error } = await supabase.from('vistorias').update(campos).eq('id', id).neq('status', 'concluida')
  if (error) throw error
}

/** Conclui (o banco carimba quem/quando e trava a vistoria) */
export async function concluirVistoria(id: string, campos: CamposVistoria): Promise<VistoriaComUnidade> {
  const { error } = await supabase.from('vistorias').update({ ...campos, status: 'concluida' }).eq('id', id)
  if (error) throw error
  return obterVistoria(id)
}
