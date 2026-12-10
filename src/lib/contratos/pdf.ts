// PDF do contrato desenhado com texto de verdade (pesquisável, leve para o WhatsApp
// e aceito pelas plataformas de assinatura), gerado no próprio aparelho.
import { jsPDF } from 'jspdf'
import { trechos, type DocBloco } from './render.ts'

export type Logo = { dataUrl: string; w: number; h: number }

const A4 = { w: 210, h: 297 }
const L = 20
const R = 190
const W = R - L
const TOPO = 34
const BASE = 280
const CORPO = 10 // pt
const LH = 4.7 // mm por linha no corpo
const RECUO = 6
const CINZA: [number, number, number] = [110, 110, 110]
const AZUL: [number, number, number] = [26, 48, 107]

type Palavra = { texto: string; negrito: boolean; w: number }

export function gerarPdfContrato(doc: DocBloco[], opcoes: { titulo: string; logo?: Logo | null }): jsPDF {
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true })
  let y = TOPO

  // mede sem "kerning": o jsPDF mede com ajuste de pares (T-A, A-Y) mas desenha sem,
  // e a palavra seguinte comia o espaço ("TAYSEPONTES")
  const medir = (s: string) => (pdf.getStringUnitWidth(s, { kerning: {} } as never) * pdf.getFontSize()) / pdf.internal.scaleFactor
  const fonte = (negrito: boolean, tam = CORPO) => pdf.setFont('helvetica', negrito ? 'bold' : 'normal').setFontSize(tam)
  const novaPagina = () => {
    pdf.addPage()
    y = TOPO
  }
  const garantir = (h: number) => {
    if (y + h > BASE) novaPagina()
  }

  /** quebra o texto (com **negrito**) em linhas de palavras medidas */
  function quebrar(texto: string, largura: number, tam = CORPO): Palavra[][] {
    const linhas: Palavra[][] = []
    for (const paragrafo of texto.split('\n')) {
      let linha: Palavra[] = []
      let usado = 0
      for (const t of trechos(paragrafo)) {
        fonte(t.negrito, tam)
        const espaco = medir(' ')
        for (const bruto of t.texto.split(/(\s+)/)) {
          if (!bruto || /^\s+$/.test(bruto)) {
            if (bruto && linha.length) linha[linha.length - 1].texto += ' '
            continue
          }
          let w = medir(bruto)
          // palavra maior que a linha (e-mail, link): corta à força
          let resto = bruto
          while (w > largura) {
            let n = resto.length - 1
            while (n > 1 && medir(resto.slice(0, n)) > largura) n--
            if (linha.length) linhas.push(linha)
            linhas.push([{ texto: resto.slice(0, n), negrito: t.negrito, w: medir(resto.slice(0, n)) }])
            linha = []
            usado = 0
            resto = resto.slice(n)
            w = medir(resto)
          }
          const larguraComEspaco = usado + (linha.length ? espaco : 0) + w
          if (linha.length && larguraComEspaco > largura) {
            linhas.push(linha)
            linha = []
            usado = 0
          }
          linha.push({ texto: resto, negrito: t.negrito, w })
          usado = linha.reduce((a, p) => a + p.w, 0) + espacosDa(linha, espaco)
        }
      }
      linhas.push(linha)
    }
    return linhas
  }
  const espacosDa = (linha: Palavra[], espaco: number) => linha.filter((p, i) => i < linha.length - 1 && p.texto.endsWith(' ')).length * espaco
  const largura = (linha: Palavra[], tam = CORPO) => {
    fonte(false, tam)
    const espaco = medir(' ')
    return linha.reduce((a, p) => a + p.w, 0) + espacosDa(linha, espaco)
  }

  function escreverLinha(linha: Palavra[], x: number, yy: number, larg: number, alinhar: 'justificar' | 'esquerda' | 'centro' | 'direita', ultima: boolean, tam = CORPO) {
    fonte(false, tam)
    const espaco = medir(' ')
    const ocupado = largura(linha, tam)
    const lacunas = linha.filter((p, i) => i < linha.length - 1 && p.texto.endsWith(' ')).length
    let extra = 0
    let cx = x
    if (alinhar === 'justificar' && !ultima && lacunas > 0) extra = (larg - ocupado) / lacunas
    else if (alinhar === 'centro') cx = x + (larg - ocupado) / 2
    else if (alinhar === 'direita') cx = x + larg - ocupado
    for (const [i, p] of linha.entries()) {
      fonte(p.negrito, tam)
      pdf.text(p.texto.trimEnd(), cx, yy)
      cx += p.w + (i < linha.length - 1 && p.texto.endsWith(' ') ? espaco + extra : 0)
    }
  }

  function paragrafo(texto: string, x: number, larg: number, alinhar: 'justificar' | 'esquerda' | 'centro' | 'direita' = 'justificar', tam = CORPO, lh = LH) {
    const linhas = quebrar(texto, larg, tam)
    for (const [i, linha] of linhas.entries()) {
      garantir(lh)
      escreverLinha(linha, x, y, larg, alinhar, i === linhas.length - 1, tam)
      y += lh
    }
  }

  const alturaAssinaturas = (b: DocBloco) => (b.t === 'assinaturas' ? 6 + Math.ceil(b.partes.length / 2) * 24 : 0)

  pdf.setTextColor(20, 20, 20)
  for (const [i, b] of doc.entries()) {
    // local/data + assinaturas não se separam de página
    const seguinte = doc[i + 1]
    if (b.t === 'p' && b.alinhar === 'direita' && seguinte?.t === 'assinaturas') garantir(LH + 2 + alturaAssinaturas(seguinte))
    if (b.t === 'assinaturas') garantir(alturaAssinaturas(b))
    switch (b.t) {
      case 'titulo': {
        garantir(14)
        y += 2
        pdf.setTextColor(...AZUL)
        paragrafo(`**${b.texto}**`, L, W, 'centro', 13, 6)
        pdf.setTextColor(20, 20, 20)
        y += 3
        break
      }
      case 'subtitulo': {
        garantir(14)
        y += 3
        paragrafo(`**${b.texto}**`, L, W, 'esquerda', 10.5, 5)
        y += 1
        break
      }
      case 'p': {
        const x = L + b.recuo * RECUO
        paragrafo(b.texto, x, R - x, b.alinhar)
        y += 1.8
        break
      }
      case 'lista': {
        const x = L + b.recuo * RECUO
        for (const item of b.itens) {
          const marcador = /^([IVX]+\.|\d+[.)ª]|[a-z]\))\s/.test(item) ? '' : '•'
          if (marcador) {
            garantir(LH)
            fonte(false)
            pdf.text(marcador, x, y)
          }
          const xi = marcador ? x + 4 : x
          paragrafo(item, xi, R - xi, 'esquerda')
        }
        y += 1.8
        break
      }
      case 'quadro': {
        const colN = b.numerado ? 9 : 0
        const colR = 44
        const colV = W - colN - colR
        const pad = 1.6
        if (b.titulo) {
          garantir(9)
          pdf.setFillColor(...AZUL).rect(L, y - 4, W, 6.5, 'F')
          pdf.setTextColor(255, 255, 255)
          fonte(true, 9.5)
          pdf.text(b.titulo, L + pad, y)
          pdf.setTextColor(20, 20, 20)
          y += 2.5
        }
        for (const l of b.linhas) {
          const lr = quebrar(`**${l.r}**`, colR - 2 * pad, 9)
          const lv = quebrar(l.v || '—', colV - 2 * pad, 9)
          const h = Math.max(lr.length, lv.length) * 4.2 + 2 * pad + 0.6
          garantir(h)
          const topo = y - 3.6
          pdf.setDrawColor(200, 205, 215).setLineWidth(0.2)
          pdf.setFillColor(242, 244, 248).rect(L, topo, colN + colR, h, 'F')
          pdf.rect(L, topo, W, h)
          if (colN) pdf.line(L + colN, topo, L + colN, topo + h)
          pdf.line(L + colN + colR, topo, L + colN + colR, topo + h)
          const yy = y + pad
          if (colN && l.n) {
            fonte(true, 9)
            pdf.text(l.n, L + colN / 2, yy, { align: 'center' })
          }
          for (const [i, linha] of lr.entries()) escreverLinha(linha, L + colN + pad, yy + i * 4.2, colR - 2 * pad, 'esquerda', true, 9)
          for (const [i, linha] of lv.entries()) escreverLinha(linha, L + colN + colR + pad, yy + i * 4.2, colV - 2 * pad, 'esquerda', true, 9)
          y += h
        }
        y += 3
        break
      }
      case 'tabela': {
        const n = b.colunas.length
        const cw = W / n
        const pad = 1.6
        const desenhaLinha = (celulas: string[], cabecalho: boolean) => {
          const qs = celulas.map((c) => quebrar(cabecalho ? `**${c}**` : c, cw - 2 * pad, 9))
          const h = Math.max(...qs.map((q) => q.length)) * 4.2 + 2 * pad + 0.6
          garantir(h)
          const topo = y - 3.6
          pdf.setDrawColor(200, 205, 215).setLineWidth(0.2)
          if (cabecalho) pdf.setFillColor(242, 244, 248).rect(L, topo, W, h, 'F')
          pdf.rect(L, topo, W, h)
          for (let i = 1; i < n; i++) pdf.line(L + i * cw, topo, L + i * cw, topo + h)
          qs.forEach((q, i) => q.forEach((linha, j) => escreverLinha(linha, L + i * cw + pad, y + pad + j * 4.2, cw - 2 * pad, 'centro', true, 9)))
          y += h
        }
        desenhaLinha(b.colunas, true)
        for (const l of b.linhas) desenhaLinha(l, false)
        y += 3
        break
      }
      case 'assinaturas': {
        y += 6
        const larg = 76
        for (let i = 0; i < b.partes.length; i += 2) {
          y += 12
          for (const [k, parte] of b.partes.slice(i, i + 2).entries()) {
            const x = k === 0 ? L : R - larg
            pdf.setDrawColor(40, 40, 40).setLineWidth(0.3).line(x, y, x + larg, y)
            const yNome = y + 4.5
            if (parte.nome) {
              const q = quebrar(`**${parte.nome}**`, larg, 9)
              q.forEach((linha, j) => escreverLinha(linha, x, yNome + j * 4, larg, 'centro', true, 9))
              fonte(false, 8.5)
              pdf.setTextColor(...CINZA).text(parte.papel, x + larg / 2, yNome + q.length * 4, { align: 'center' })
            } else {
              fonte(false, 8.5)
              pdf.setTextColor(...CINZA).text(parte.papel, x + larg / 2, yNome, { align: 'center' })
            }
            pdf.setTextColor(20, 20, 20)
          }
          y += 12
        }
        break
      }
      case 'quebra':
        novaPagina()
        break
    }
  }

  // timbre e numeração em todas as páginas
  const total = pdf.getNumberOfPages()
  for (let i = 1; i <= total; i++) {
    pdf.setPage(i)
    if (opcoes.logo) {
      const h = 11
      const w = (opcoes.logo.w / opcoes.logo.h) * h
      pdf.addImage(opcoes.logo.dataUrl, 'PNG', (A4.w - w) / 2, 10, w, h, 'logo', 'FAST')
    }
    pdf.setDrawColor(...AZUL).setLineWidth(0.4).line(L, 25, R, 25)
    fonte(false, 8)
    pdf.setTextColor(...CINZA)
    pdf.text(`Página ${i} de ${total}`, A4.w / 2, 290, { align: 'center' })
    pdf.text('Rubricas: ________  ________', R, 290, { align: 'right' })
    pdf.setTextColor(20, 20, 20)
  }
  pdf.setProperties({ title: opcoes.titulo, author: 'Feitosa Participações Imobiliárias', subject: opcoes.titulo })
  return pdf
}
