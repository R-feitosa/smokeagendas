import { supabase } from './supabase'
import { prepararImagem } from './imagem'
import { brl } from './valor'

export { brl, lerValor } from './valor'
import type { DadosOS, FotoOS, HistoricoOS, MomentoFoto, OrdemServico, StatusOS } from './types'

export const BUCKET_FOTOS = 'agenda-os-fotos'

export const ROTULO_STATUS: Record<StatusOS, string> = {
  aberta: 'Aberta',
  em_andamento: 'Em andamento',
  aguardando_peca: 'Aguardando peça',
  concluida: 'Concluída',
  cancelada: 'Cancelada',
}




/** O banco devolve a mensagem da regra (ex.: falta foto de DEPOIS); mostramos ela à pessoa. */
function erroLegivel(e: { message?: string } | null, padrao: string): Error {
  const msg = e?.message ?? ''
  if (/os_concluida_tem_servico/.test(msg)) return new Error('Descreva o serviço executado antes de concluir')
  if (/os_cancelada_tem_motivo/.test(msg)) return new Error('Informe o motivo do cancelamento')
  if (/os_checklist_valido/.test(msg)) return new Error('Checklist inválido')
  if (/os_gastos_validos/.test(msg)) return new Error('Confira os gastos: cada um precisa de descrição e valor maior que zero')
  if (/os_gastos_coerentes/.test(msg)) return new Error('Marcou "não teve gasto", mas há gastos preenchidos')
  if (/os_assinatura_coerente/.test(msg)) return new Error('Informe o nome de quem assinou')
  if (/^(Para fechar|Para concluir|OS |Uma OS|Número|Só |A foto|A equipe|Você não|Sem equipe|O técnico|Pessoa não|Checklist)/.test(msg))
    return new Error(msg)
  return new Error(padrao)
}

export async function listarOS(): Promise<OrdemServico[]> {
  const { data, error } = await supabase
    .from('os_ordens')
    .select('*')
    .order('aberta_em', { ascending: false })
    .limit(500)
  if (error) throw erroLegivel(error, 'Não foi possível carregar as OS')
  return data as OrdemServico[]
}

export async function obterOS(id: string): Promise<OrdemServico> {
  const { data, error } = await supabase.from('os_ordens').select('*').eq('id', id).single()
  if (error) throw erroLegivel(error, 'OS não encontrada')
  return data as OrdemServico
}

export async function criarOS(dados: Partial<DadosOS>): Promise<OrdemServico> {
  const { data, error } = await supabase.from('os_ordens').insert(dados).select('*').single()
  if (error) throw erroLegivel(error, 'Não foi possível abrir a OS')
  return data as OrdemServico
}

export async function mudarStatus(
  id: string,
  status: StatusOS,
  extra: Partial<Pick<OrdemServico, 'servico_executado' | 'motivo_cancelamento' | 'teve_gasto' | 'gastos'>> = {},
): Promise<OrdemServico> {
  const { data, error } = await supabase
    .from('os_ordens')
    .update({ status, ...extra })
    .eq('id', id)
    .select('*')
    .single()
  if (error) throw erroLegivel(error, 'Não foi possível mudar o status')
  return data as OrdemServico
}

/** Troca o imóvel de uma OS aberta (apartamento, prédio todo ou nenhum); o banco grava o rótulo. */
export async function vincularImovel(
  id: string,
  campos: { unidade_id: string | null; predio_id: string | null },
): Promise<OrdemServico> {
  const { data, error } = await supabase.from('os_ordens').update(campos).eq('id', id).select('*').single()
  if (error) throw erroLegivel(error, 'Não foi possível trocar o apartamento')
  return data as OrdemServico
}

/** OS de um apartamento (as abertas primeiro), para a folha da aba Apartamentos. */
export async function listarOSDaUnidade(unidadeId: string): Promise<OrdemServico[]> {
  const { data, error } = await supabase
    .from('os_ordens')
    .select('*')
    .eq('unidade_id', unidadeId)
    .neq('status', 'cancelada')
    .order('aberta_em', { ascending: false })
    .limit(50)
  if (error) throw erroLegivel(error, 'Não foi possível carregar as OS do apartamento')
  const lista = data as OrdemServico[]
  return [...lista.filter((o) => o.status !== 'concluida'), ...lista.filter((o) => o.status === 'concluida')]
}

/** Quantas OS abertas cada apartamento tem (marca no quadro de Apartamentos). */
export async function osAbertasPorUnidade(): Promise<Map<string, number>> {
  const { data, error } = await supabase
    .from('os_ordens')
    .select('unidade_id')
    .not('unidade_id', 'is', null)
    .not('status', 'in', '(concluida,cancelada)')
  if (error) throw error
  const m = new Map<string, number>()
  for (const { unidade_id } of data as { unidade_id: string }[]) m.set(unidade_id, (m.get(unidade_id) ?? 0) + 1)
  return m
}

// ---------------------------------------------------------------
// Fotos
// ---------------------------------------------------------------

export async function listarFotos(osId: string): Promise<FotoOS[]> {
  const { data, error } = await supabase
    .from('os_fotos')
    .select('*')
    .eq('os_id', osId)
    .order('criado_em')
  if (error) throw erroLegivel(error, 'Não foi possível carregar as fotos')
  const fotos = data as FotoOS[]
  if (fotos.length === 0) return fotos

  // bucket privado: URL assinada válida por 1 hora
  const { data: urls } = await supabase.storage
    .from(BUCKET_FOTOS)
    .createSignedUrls(fotos.map((f) => f.caminho), 3600)
  const porCaminho = new Map((urls ?? []).map((u) => [u.path, u.signedUrl]))
  return fotos.map((f) => ({ ...f, url: porCaminho.get(f.caminho) ?? undefined }))
}

/**
 * Envia a foto: reduz → sobe para o Storage → grava o registro.
 * Se o registro falhar, apaga o arquivo para não deixar órfão.
 */
export async function enviarFoto(
  os: Pick<OrdemServico, 'id' | 'user_id'>,
  momento: MomentoFoto,
  arquivo: File,
  legenda?: string,
): Promise<void> {
  const img = await prepararImagem(arquivo)
  const caminho = `${os.user_id}/${os.id}/${momento}/${crypto.randomUUID()}.${img.ext}`

  const { error: errUp } = await supabase.storage.from(BUCKET_FOTOS).upload(caminho, img.blob, {
    contentType: img.blob.type || 'image/jpeg',
    upsert: false,
  })
  if (errUp) throw new Error('Falha ao enviar a foto. Verifique a conexão e tente de novo.')

  const { error } = await supabase.from('os_fotos').insert({
    os_id: os.id,
    momento,
    caminho,
    legenda: legenda?.trim() || null,
    tamanho_bytes: img.blob.size,
    largura: img.largura,
    altura: img.altura,
  })
  if (error) {
    await supabase.storage.from(BUCKET_FOTOS).remove([caminho])
    throw erroLegivel(error, 'Não foi possível registrar a foto')
  }
}

/** Apaga o registro primeiro (o banco recusa se a OS estiver concluída); depois o arquivo. */
export async function excluirFoto(foto: FotoOS): Promise<void> {
  const { error } = await supabase.from('os_fotos').delete().eq('id', foto.id)
  if (error) throw erroLegivel(error, 'Não foi possível remover a foto')
  await supabase.storage.from(BUCKET_FOTOS).remove([foto.caminho])
}

export async function listarHistorico(osId: string): Promise<HistoricoOS[]> {
  const { data, error } = await supabase
    .from('os_historico')
    .select('id, quando, acao, de, para, detalhe, autor_nome')
    .eq('os_id', osId)
    .order('quando')
  if (error) throw erroLegivel(error, 'Não foi possível carregar o histórico')
  return data as HistoricoOS[]
}

// ---------------------------------------------------------------
// Indicadores e exportação
// ---------------------------------------------------------------

export function estaAtrasada(os: OrdemServico, agora = Date.now()): boolean {
  if (!os.prazo || os.status === 'concluida' || os.status === 'cancelada') return false
  return new Date(os.prazo).getTime() < agora
}

export type IndicadoresOS = {
  abertas: number           // aberta + em andamento + aguardando peça
  atrasadas: number
  concluidasMes: number
  noPrazoPct: number | null // % concluídas (no mês) dentro do prazo, entre as que tinham prazo
  tempoMedioH: number | null // abertura → conclusão (mês), em horas
  gastoMes: number          // R$ gastos nas OS resolvidas no mês
}

export function calcularIndicadores(lista: OrdemServico[], agora = new Date()): IndicadoresOS {
  const iniMes = new Date(agora.getFullYear(), agora.getMonth(), 1).getTime()
  const ativas = lista.filter((o) => ['aberta', 'em_andamento', 'aguardando_peca'].includes(o.status))
  const concl = lista.filter((o) => o.status === 'concluida' && o.concluida_em && new Date(o.concluida_em).getTime() >= iniMes)
  const comPrazo = concl.filter((o) => o.prazo)
  const noPrazo = comPrazo.filter((o) => new Date(o.concluida_em!).getTime() <= new Date(o.prazo!).getTime())
  const horas = concl.map((o) => (new Date(o.concluida_em!).getTime() - new Date(o.aberta_em).getTime()) / 3_600_000)
  return {
    abertas: ativas.length,
    atrasadas: ativas.filter((o) => estaAtrasada(o, agora.getTime())).length,
    concluidasMes: concl.length,
    noPrazoPct: comPrazo.length ? Math.round((noPrazo.length / comPrazo.length) * 100) : null,
    gastoMes: Math.round(concl.reduce((t, o) => t + Number(o.gasto_total ?? 0), 0) * 100) / 100,
    tempoMedioH: horas.length ? Math.round((horas.reduce((a, b) => a + b, 0) / horas.length) * 10) / 10 : null,
  }
}

/** Planilha do arquivo: CSV com ";" e BOM (abre certo no Excel em PT-BR). */
export function exportarCsv(lista: OrdemServico[]): void {
  const dt = (iso: string | null) => (iso ? new Date(iso).toLocaleString('pt-BR') : '')
  const dias = (o: OrdemServico) =>
    o.concluida_em ? String(Math.round(((new Date(o.concluida_em).getTime() - new Date(o.aberta_em).getTime()) / 86_400_000) * 10) / 10).replace('.', ',') : ''
  const cab = ['Número', 'Situação', 'Apartamento', 'Quem resolveu', 'Problema', 'Relato do problema', 'Aberta em', 'Resolvida em', 'Dias para resolver', 'Teve gasto', 'Gastos (com o quê)', 'Total gasto (R$)']
  const linhas = lista.map((o) => [
    o.numero, o.status === 'concluida' ? 'Resolvida' : ROTULO_STATUS[o.status], o.unidade_rotulo, o.tecnico, o.problema, o.observacoes,
    dt(o.aberta_em), dt(o.concluida_em), dias(o),
    o.teve_gasto == null ? '' : o.teve_gasto ? 'Sim' : 'Não',
    (o.gastos ?? []).map((g) => `${g.descricao}: ${brl(g.valor)}`).join(' | '),
    o.teve_gasto ? String(o.gasto_total ?? 0).replace('.', ',') : '',
  ])
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""').replace(/\r?\n/g, ' ')}"`
  const csv = '\ufeff' + [cab, ...linhas].map((l) => l.map(esc).join(';')).join('\r\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `os-arquivo-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

export function descreverHistorico(h: HistoricoOS): string {
  const st = (s: string | null) => (s && s in ROTULO_STATUS ? ROTULO_STATUS[s as keyof typeof ROTULO_STATUS] : s ?? '')
  const mo = (s: string | null) => ({ antes: 'antes', durante: 'durante', depois: 'depois' } as Record<string, string>)[s ?? ''] ?? s ?? ''
  switch (h.acao) {
    case 'abertura': return `OS aberta (${h.detalhe})`
    case 'status': return `Status: ${st(h.de)} → ${st(h.para)}${h.detalhe ? ` — ${h.detalhe}` : ''}`
    case 'foto_incluida': return `Foto de ${mo(h.para)} incluída${h.detalhe ? ` — ${h.detalhe}` : ''}`
    case 'foto_removida': return `Foto de ${mo(h.de)} removida${h.detalhe ? ` — ${h.detalhe}` : ''}`
    case 'atribuicao': return h.para ? `Atribuída a ${h.para}${h.de ? ` (antes: ${h.de})` : ''}` : 'Técnico removido'
    case 'assinatura': return `Assinatura do cliente colhida — ${h.detalhe ?? ''}`
    case 'assinatura_removida': return 'Assinatura do cliente removida'
    case 'edicao': return 'Dados editados'
  }
}

