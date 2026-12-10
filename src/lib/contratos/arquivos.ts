// Arquivos do contrato (PDF e Word) e envio pelo WhatsApp.
import timbreUrl from '../../assets/timbre-feitosa.png'
import { nomeArquivo, trechos, type DocBloco } from './render'
import type { Logo } from './pdf'

let logoCache: Promise<Logo | null> | null = null

/** timbre da Feitosa como dataURL (para o PDF e o Word); sem timbre o contrato sai mesmo assim */
export function carregarTimbre(): Promise<Logo | null> {
  logoCache ??= (async () => {
    try {
      const blob = await (await fetch(timbreUrl)).blob()
      const dataUrl = await new Promise<string>((ok, falha) => {
        const r = new FileReader()
        r.onload = () => ok(String(r.result))
        r.onerror = () => falha(r.error)
        r.readAsDataURL(blob)
      })
      const bmp = await createImageBitmap(blob)
      const logo = { dataUrl, w: bmp.width, h: bmp.height }
      bmp.close()
      return logo
    } catch {
      return null
    }
  })()
  return logoCache
}

export async function gerarPdf(doc: DocBloco[], titulo: string): Promise<File> {
  const [{ gerarPdfContrato }, logo] = await Promise.all([import('./pdf'), carregarTimbre()])
  const pdf = gerarPdfContrato(doc, { titulo, logo })
  return new File([pdf.output('blob')], nomeArquivo(titulo, 'pdf'), { type: 'application/pdf' })
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const rico = (s: string) =>
  trechos(s)
    .map((t) => (t.negrito ? `<b>${esc(t.texto)}</b>` : esc(t.texto)))
    .join('')
    .replace(/\n/g, '<br>')

/** HTML do contrato (Word abre como documento editável) */
export function htmlDoContrato(doc: DocBloco[], titulo: string, logo: Logo | null): string {
  const partes: string[] = []
  for (const b of doc) {
    switch (b.t) {
      case 'titulo':
        partes.push(`<h1>${esc(b.texto)}</h1>`)
        break
      case 'subtitulo':
        partes.push(`<h2>${esc(b.texto)}</h2>`)
        break
      case 'p': {
        const al = b.alinhar === 'justificar' ? 'justify' : b.alinhar === 'centro' ? 'center' : 'right'
        partes.push(`<p style="text-align:${al};margin-left:${b.recuo * 0.6}cm">${rico(b.texto)}</p>`)
        break
      }
      case 'lista':
        partes.push(`<ul style="margin-left:${b.recuo * 0.6}cm">${b.itens.map((i) => `<li>${rico(i)}</li>`).join('')}</ul>`)
        break
      case 'quadro':
        partes.push(
          `<table class="quadro">${b.titulo ? `<tr><th colspan="${b.numerado ? 3 : 2}" class="cab">${esc(b.titulo)}</th></tr>` : ''}${b.linhas
            .map((l) => `<tr>${b.numerado ? `<td class="n">${esc(l.n)}</td>` : ''}<td class="r">${esc(l.r)}</td><td>${rico(l.v)}</td></tr>`)
            .join('')}</table>`,
        )
        break
      case 'tabela':
        partes.push(
          `<table class="tabela"><tr>${b.colunas.map((c) => `<th>${esc(c)}</th>`).join('')}</tr>${b.linhas
            .map((l) => `<tr>${l.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`)
            .join('')}</table>`,
        )
        break
      case 'assinaturas':
        partes.push(
          `<table class="assinaturas">${Array.from({ length: Math.ceil(b.partes.length / 2) }, (_, i) => b.partes.slice(i * 2, i * 2 + 2))
            .map((par) => `<tr>${par.map((p) => `<td><br><br>______________________________________<br><b>${esc(p.nome)}</b><br>${esc(p.papel)}</td>`).join('')}</tr>`)
            .join('')}</table>`,
        )
        break
      case 'quebra':
        partes.push('<br style="page-break-before:always">')
        break
    }
  }
  const timbre = logo ? `<p style="text-align:center"><img src="${logo.dataUrl}" width="220" alt="Feitosa"></p>` : ''
  return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8"><title>${esc(titulo)}</title>
<style>
@page { size: 21cm 29.7cm; margin: 2cm 2cm 2cm 2cm; }
body { font-family: Arial, Helvetica, sans-serif; font-size: 10pt; color: #141414; }
h1 { font-size: 13pt; text-align: center; color: #1a306b; margin: 10pt 0; }
h2 { font-size: 10.5pt; margin: 12pt 0 4pt; }
p { margin: 0 0 6pt; line-height: 1.35; }
table { border-collapse: collapse; width: 100%; margin: 4pt 0 10pt; }
.quadro td, .tabela td, .tabela th { border: 1px solid #c8cdd7; padding: 3pt 5pt; font-size: 9pt; vertical-align: top; }
.quadro .r, .quadro .n, .tabela th { background: #f2f4f8; font-weight: bold; }
.quadro .n { width: 0.8cm; text-align: center; }
.quadro .r { width: 4cm; }
.quadro .cab { background: #1a306b; color: #fff; text-align: left; padding: 3pt 5pt; }
.tabela td, .tabela th { text-align: center; }
.assinaturas td { width: 50%; text-align: center; padding: 14pt 8pt 0; font-size: 9pt; }
</style></head>
<body>${timbre}${partes.join('\n')}</body></html>`
}

export async function gerarWord(doc: DocBloco[], titulo: string): Promise<File> {
  const html = htmlDoContrato(doc, titulo, await carregarTimbre())
  // .doc em HTML: o Word (e o Google Docs) abre e edita normalmente, sem biblioteca extra
  return new File(['﻿', html], nomeArquivo(titulo, 'doc'), { type: 'application/msword' })
}

/** Link do WhatsApp para a conversa com o cliente (computador: anexa o PDF baixado) */
export function linkWhatsApp(telefone55: string | null, texto: string): string {
  const t = encodeURIComponent(texto)
  return telefone55 ? `https://wa.me/${telefone55}?text=${t}` : `https://wa.me/?text=${t}`
}
