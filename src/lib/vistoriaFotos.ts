import { prepararImagem } from './imagem'
import { supabase } from './supabase'

/** Fotos da vistoria (migration 0018): bucket privado, caminho <vistoria_id>/<arquivo>. */
export const BUCKET_VISTORIA = 'agenda-vistoria-fotos'

export type FotoVistoria = {
  id: string
  vistoria_id: string
  caminho: string
  legenda: string | null
  autor_nome: string | null
  criado_em: string
  /** URL assinada temporária (preenchida no app) */
  url?: string
}

export async function listarFotosVistoria(vistoriaId: string): Promise<FotoVistoria[]> {
  const { data, error } = await supabase.from('vistoria_fotos').select('*').eq('vistoria_id', vistoriaId).order('criado_em')
  if (error) throw error
  const fotos = data as FotoVistoria[]
  if (!fotos.length) return fotos
  const { data: urls } = await supabase.storage.from(BUCKET_VISTORIA).createSignedUrls(fotos.map((f) => f.caminho), 3600)
  const porCaminho = new Map((urls ?? []).map((u) => [u.path, u.signedUrl]))
  return fotos.map((f) => ({ ...f, url: porCaminho.get(f.caminho) ?? undefined }))
}

/** Reduz → sobe para o Storage → grava o registro (se o registro falhar, apaga o arquivo). */
export async function enviarFotoVistoria(vistoriaId: string, arquivo: File, legenda?: string): Promise<void> {
  const img = await prepararImagem(arquivo)
  const caminho = `${vistoriaId}/${crypto.randomUUID()}.${img.ext}`
  const { error: errUp } = await supabase.storage
    .from(BUCKET_VISTORIA)
    .upload(caminho, img.blob, { contentType: img.blob.type || 'image/jpeg', upsert: false })
  if (errUp) throw new Error('Falha ao enviar a foto. Verifique a conexão e tente de novo.')
  const { error } = await supabase.from('vistoria_fotos').insert({
    vistoria_id: vistoriaId,
    caminho,
    legenda: legenda?.trim() || null,
    tamanho_bytes: img.blob.size,
    largura: img.largura,
    altura: img.altura,
  })
  if (error) {
    await supabase.storage.from(BUCKET_VISTORIA).remove([caminho])
    throw new Error(/conclu/i.test(error.message) ? 'Vistoria concluída: não recebe mais fotos.' : 'Não foi possível registrar a foto.')
  }
}

export async function legendarFotoVistoria(id: string, legenda: string): Promise<void> {
  const { error } = await supabase.from('vistoria_fotos').update({ legenda: legenda.trim() || null }).eq('id', id)
  if (error) throw new Error('Não foi possível salvar a legenda.')
}

/** Apaga o registro primeiro (o banco recusa se a vistoria estiver concluída); depois o arquivo. */
export async function excluirFotoVistoria(f: FotoVistoria): Promise<void> {
  const { error } = await supabase.from('vistoria_fotos').delete().eq('id', f.id)
  if (error) throw new Error('Não foi possível remover a foto.')
  await supabase.storage.from(BUCKET_VISTORIA).remove([f.caminho])
}

/** Fotos prontas para o documento: imagem embutida (data URL), reduzida para a folha A4. */
export async function fotosParaDocumento(vistoriaId: string): Promise<(FotoVistoria & { dados: string })[]> {
  const fotos = await listarFotosVistoria(vistoriaId)
  const prontas = await Promise.all(
    fotos.map(async (f) => {
      try {
        if (!f.url) return null
        // foto que não chega em 15 s fica de fora (antes o documento esperava para sempre)
        const bmp = await createImageBitmap(await (await fetch(f.url, { signal: AbortSignal.timeout(15_000) })).blob())
        const k = Math.min(1, 1000 / Math.max(bmp.width, bmp.height))
        const c = document.createElement('canvas')
        c.width = Math.round(bmp.width * k)
        c.height = Math.round(bmp.height * k)
        c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
        bmp.close()
        return { ...f, dados: c.toDataURL('image/jpeg', 0.82) }
      } catch {
        return null
      }
    }),
  )
  return prontas.filter((f): f is FotoVistoria & { dados: string } => !!f)
}
