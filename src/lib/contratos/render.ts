// Molde + valores → documento pronto (texto final), usado pelo PDF, pelo Word e pela prévia.
import { blocoAtivo, linhaVisivel, preencher, type Bloco, type Contexto, type Modelo, type Valores } from './modelo.ts'

export type DocBloco =
  | { t: 'titulo'; texto: string }
  | { t: 'subtitulo'; texto: string }
  | { t: 'p'; texto: string; recuo: number; alinhar: 'justificar' | 'centro' | 'direita' }
  | { t: 'quadro'; titulo: string | null; numerado: boolean; linhas: { n: string; r: string; v: string }[] }
  | { t: 'tabela'; colunas: string[]; linhas: string[][] }
  | { t: 'lista'; itens: string[]; recuo: number }
  | { t: 'assinaturas'; partes: { nome: string; papel: string }[] }
  | { t: 'quebra' }

/** valores digitados não podem criar negrito (** é marcação do molde) */
function semMarcacao(v: Valores): Valores {
  const out: Valores = {}
  for (const [k, x] of Object.entries(v)) out[k] = Array.isArray(x) ? x.map((l) => l.map((c) => c.replace(/\*\*/g, '*'))) : String(x ?? '').replace(/\*\*/g, '*')
  return out
}

export function montarDocumento(m: Pick<Modelo, 'campos' | 'corpo'>, valores: Valores): DocBloco[] {
  const ctx: Contexto = { modelo: m, valores: semMarcacao(valores) }
  const f = (s: string) => preencher(s, ctx)
  const out: DocBloco[] = []
  for (const b of m.corpo as Bloco[]) {
    if (!blocoAtivo(b, ctx)) continue
    switch (b.t) {
      case 'titulo':
      case 'subtitulo':
        out.push({ t: b.t, texto: f(b.texto) })
        break
      case 'p':
        out.push({ t: 'p', texto: f(b.texto), recuo: b.recuo ?? 0, alinhar: b.alinhar ?? 'justificar' })
        break
      case 'quadro': {
        const linhas = b.linhas.filter((l) => linhaVisivel(l, ctx)).map((l) => ({ n: l.n ?? '', r: f(l.r), v: f(l.v) }))
        out.push({ t: 'quadro', titulo: b.titulo ? f(b.titulo) : null, numerado: b.linhas.some((l) => l.n), linhas })
        break
      }
      case 'tabela': {
        const campo = m.campos.find((c) => c.chave === b.campo)
        const bruto = ctx.valores[b.campo]
        const linhas = (Array.isArray(bruto) ? bruto : []).filter((l) => l.some((c) => c.trim())).map((l) => l.map((c) => c.trim()))
        if (campo?.colunas && linhas.length) out.push({ t: 'tabela', colunas: campo.colunas.map((c) => c.rotulo), linhas })
        break
      }
      case 'lista':
        out.push({ t: 'lista', itens: b.itens.map(f).filter((x) => x.trim()), recuo: b.recuo ?? 0 })
        break
      case 'assinaturas':
        out.push({ t: 'assinaturas', partes: b.partes.map((p) => ({ nome: f(p.nome), papel: f(p.papel) })) })
        break
      case 'quebra':
        out.push({ t: 'quebra' })
        break
    }
  }
  return out
}

/** "**negrito** normal" → trechos */
export function trechos(texto: string): { texto: string; negrito: boolean }[] {
  const out: { texto: string; negrito: boolean }[] = []
  texto.split('**').forEach((parte, i) => {
    if (parte) out.push({ texto: parte, negrito: i % 2 === 1 })
  })
  return out
}

/** nome de arquivo sem acento (com acento alguns aparelhos trocam por "download") */
export function nomeArquivo(titulo: string, ext: string): string {
  const base = titulo.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w\s.-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 120)
  return `${base || 'Contrato'}.${ext}`
}
