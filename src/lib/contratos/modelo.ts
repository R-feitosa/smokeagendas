// Motor dos moldes de contrato: campos que o colaborador preenche, contas automáticas
// (fórmulas), formatação (R$, datas, CPF) e o texto final com os campos trocados.
// Sem IA: o texto jurídico sai exatamente como está no molde.
import { inteiroPorExtenso, reaisPorExtenso } from './extenso.ts'

export type TipoCampo =
  | 'texto'
  | 'texto_longo'
  | 'cpf'
  | 'cpf_cnpj'
  | 'telefone'
  | 'email'
  | 'data'
  | 'moeda'
  | 'inteiro'
  | 'opcao'
  | 'tabela'

export type Coluna = { chave: string; rotulo: string }

export type Campo = {
  chave: string
  rotulo: string
  tipo: TipoCampo
  grupo?: string
  obrigatorio?: boolean
  padrao?: string
  ajuda?: string
  exemplo?: string
  opcoes?: string[]
  /** campo calculado (não editável), ex.: "diaria * dias(entrada, saida)" */
  formula?: string
  /** campo tabela: colunas de cada linha */
  colunas?: Coluna[]
  /** vem preenchido pelo imóvel escolhido (pode ser editado) */
  origem?: 'numero' | 'predio' | 'endereco'
}

export type LinhaQuadro = { n?: string; r: string; v: string; opcional?: boolean; se?: string }

export type Bloco = { se?: string } & (
  | { t: 'titulo'; texto: string }
  | { t: 'subtitulo'; texto: string }
  | { t: 'p'; texto: string; recuo?: number; alinhar?: 'centro' | 'direita' }
  | { t: 'quadro'; titulo?: string; linhas: LinhaQuadro[] }
  | { t: 'tabela'; campo: string }
  | { t: 'lista'; itens: string[]; recuo?: number }
  | { t: 'assinaturas'; partes: { nome: string; papel: string }[] }
  | { t: 'quebra' }
)

export type Regra = { condicao: string; mensagem: string; bloqueia?: boolean }

export type ImovelDoModelo = {
  /** categorias de prédio aceitas (locacao | temporada) */
  categorias?: string[]
  /** nomes de prédio aceitos (ex.: "Connect Office") */
  predios?: string[]
  obrigatorio?: boolean
}

export type Modelo = {
  id: string
  chave: string
  nome: string
  descricao: string | null
  ordem: number
  imovel: ImovelDoModelo | null
  campos: Campo[]
  corpo: Bloco[]
  regras: Regra[]
}

/** Valores como digitados: texto, ou linhas da tabela */
export type Valores = Record<string, string | string[][]>

// ------------------------------------------------------------------ números e datas

/** "1.300,00" | "1300" | "1300.5" | "R$ 650" → número; vazio/inválido → null */
export function lerMoeda(s: string | undefined | null): number | null {
  if (s == null) return null
  let t = String(s).replace(/[R$\s]/g, '')
  if (!t) return null
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.')
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '') // "1.300" = mil e trezentos
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

export function moeda(n: number): string {
  return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/ /g, ' ')
}

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

/** "2026-12-09" → Date local (meio-dia, para não virar o dia por fuso) */
export function lerData(iso: string | undefined | null): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso ?? '').trim())
  if (!m) return null
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12)
  return d.getMonth() === Number(m[2]) - 1 ? d : null
}

const dois = (n: number) => String(n).padStart(2, '0')
export const dataCurta = (d: Date) => `${dois(d.getDate())}/${dois(d.getMonth() + 1)}/${d.getFullYear()}`
export const dataPorExtenso = (d: Date) => `${dois(d.getDate())} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`
export const hojeIso = (d = new Date()) => `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`

/** dias entre duas datas (saída − entrada) */
export function diasEntre(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / 86_400_000)
}

// ------------------------------------------------------------------ documentos

const digitos = (s: string) => s.replace(/\D/g, '')

export function cpfValido(s: string): boolean {
  const d = digitos(s)
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false
  for (const t of [9, 10]) {
    let soma = 0
    for (let i = 0; i < t; i++) soma += Number(d[i]) * (t + 1 - i)
    const dv = ((soma * 10) % 11) % 10
    if (dv !== Number(d[t])) return false
  }
  return true
}

export function cnpjValido(s: string): boolean {
  const d = digitos(s)
  if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false
  const calc = (n: number) => {
    const pesos = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
    const soma = pesos.reduce((acc, p, i) => acc + p * Number(d[i]), 0)
    const r = soma % 11
    return r < 2 ? 0 : 11 - r
  }
  return calc(12) === Number(d[12]) && calc(13) === Number(d[13])
}

export function formatarCpfCnpj(s: string): string {
  const d = digitos(s)
  if (d.length === 11) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
  if (d.length === 14) return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5')
  return s.trim()
}

export function formatarTelefone(s: string): string {
  const d = digitos(s).replace(/^55(?=\d{10,11}$)/, '')
  if (d.length === 11) return d.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3')
  if (d.length === 10) return d.replace(/(\d{2})(\d{4})(\d{4})/, '($1) $2-$3')
  return s.trim()
}

/** número para o link do WhatsApp (DDI 55) */
export function telefoneWhats(s: string | undefined | null): string | null {
  const d = digitos(String(s ?? ''))
  if (d.length === 10 || d.length === 11) return `55${d}`
  if ((d.length === 12 || d.length === 13) && d.startsWith('55')) return d
  return null
}

// ------------------------------------------------------------------ fórmulas

type Valor = number | string | boolean | Date | null

type Token = { k: 'num'; v: number } | { k: 'id'; v: string } | { k: 'op'; v: string } | { k: 'str'; v: string }

function tokens(src: string): Token[] {
  const out: Token[] = []
  const re = /\s*(?:(\d+(?:[.,]\d+)?)|([A-Za-z_][A-Za-z0-9_]*)|('[^']*')|(>=|<=|==|!=|&&|\|\||[-+*/(),<>!]))/y
  let i = 0
  while (i < src.length) {
    if (/^\s*$/.test(src.slice(i))) break
    re.lastIndex = i
    const m = re.exec(src)
    if (!m) throw new Error(`Fórmula inválida perto de "${src.slice(i, i + 12)}"`)
    if (m[1]) out.push({ k: 'num', v: Number(m[1].replace(',', '.')) })
    else if (m[2]) out.push({ k: 'id', v: m[2] })
    else if (m[3]) out.push({ k: 'str', v: m[3].slice(1, -1) })
    else out.push({ k: 'op', v: m[4] })
    i = re.lastIndex
  }
  return out
}

const comoNumero = (v: Valor): number => {
  if (typeof v === 'number') return v
  if (typeof v === 'boolean') return v ? 1 : 0
  if (v instanceof Date) return v.getTime()
  if (typeof v === 'string') return lerMoeda(v) ?? 0
  return 0
}
const verdadeiro = (v: Valor): boolean => (typeof v === 'string' ? v.trim() !== '' : typeof v === 'number' ? v !== 0 : !!v)

const FUNCOES: Record<string, (...a: Valor[]) => Valor> = {
  dias: (a, b) => (a instanceof Date && b instanceof Date ? diasEntre(a, b) : null),
  max: (...a) => Math.max(...a.map(comoNumero)),
  min: (...a) => Math.min(...a.map(comoNumero)),
  arred: (a, c) => {
    const k = 10 ** comoNumero(c ?? 2)
    return Math.round(comoNumero(a) * k) / k
  },
  vazio: (a) => !verdadeiro(a),
}

/** Avalia uma fórmula simples (+ − × ÷, comparações, &&, ||, dias(a,b), max, min, arred). */
export function avaliar(formula: string, ler: (id: string) => Valor): Valor {
  const tk = tokens(formula)
  let p = 0
  const ver = () => tk[p]
  const op = (v: string) => {
    const t = tk[p]
    if (t && t.k === 'op' && t.v === v) {
      p++
      return true
    }
    return false
  }
  const ou = (): Valor => {
    let a = e()
    while (op('||')) {
      const b = e()
      a = verdadeiro(a) || verdadeiro(b)
    }
    return a
  }
  const e = (): Valor => {
    let a = comp()
    while (op('&&')) {
      const b = comp()
      a = verdadeiro(a) && verdadeiro(b)
    }
    return a
  }
  const comp = (): Valor => {
    const a = soma()
    for (const o of ['>=', '<=', '==', '!=', '>', '<']) {
      if (op(o)) {
        const b = soma()
        if (o === '==' || o === '!=') {
          const igual = typeof a === 'string' || typeof b === 'string' ? String(a ?? '') === String(b ?? '') : comoNumero(a) === comoNumero(b)
          return o === '==' ? igual : !igual
        }
        const x = comoNumero(a), y = comoNumero(b)
        return o === '>=' ? x >= y : o === '<=' ? x <= y : o === '>' ? x > y : x < y
      }
    }
    return a
  }
  const soma = (): Valor => {
    let a = prod()
    for (;;) {
      if (op('+')) a = comoNumero(a) + comoNumero(prod())
      else if (op('-')) a = comoNumero(a) - comoNumero(prod())
      else return a
    }
  }
  const prod = (): Valor => {
    let a = un()
    for (;;) {
      if (op('*')) a = comoNumero(a) * comoNumero(un())
      else if (op('/')) {
        const b = comoNumero(un())
        a = b === 0 ? 0 : comoNumero(a) / b
      } else return a
    }
  }
  const un = (): Valor => {
    if (op('-')) return -comoNumero(un())
    if (op('!')) return !verdadeiro(un())
    return prim()
  }
  const prim = (): Valor => {
    const t = ver()
    if (!t) throw new Error('Fórmula incompleta')
    p++
    if (t.k === 'num') return t.v
    if (t.k === 'str') return t.v
    if (t.k === 'op' && t.v === '(') {
      const v = ou()
      if (!op(')')) throw new Error('Falta ")" na fórmula')
      return v
    }
    if (t.k === 'id') {
      if (op('(')) {
        const fn = FUNCOES[t.v]
        if (!fn) throw new Error(`Função desconhecida: ${t.v}`)
        const args: Valor[] = []
        if (!op(')')) {
          do args.push(ou())
          while (op(','))
          if (!op(')')) throw new Error('Falta ")" na fórmula')
        }
        return fn(...args)
      }
      return ler(t.v)
    }
    throw new Error(`Fórmula inválida: "${t.v}"`)
  }
  const v = ou()
  if (p < tk.length) throw new Error('Fórmula com sobra no fim')
  return v
}

// ------------------------------------------------------------------ valores do contrato

export type Contexto = {
  modelo: Pick<Modelo, 'campos'>
  valores: Valores
}

const campoDe = (m: Pick<Modelo, 'campos'>, chave: string) => m.campos.find((c) => c.chave === chave)

/** valor "bruto" de um campo para as fórmulas: número (moeda/inteiro), Date (data) ou texto */
function valorParaFormula(ctx: Contexto, chave: string, pilha: string[] = []): Valor {
  const c = campoDe(ctx.modelo, chave)
  if (!c) return null
  if (c.formula) {
    if (pilha.includes(chave)) throw new Error(`Fórmula circular em ${chave}`)
    return avaliar(c.formula, (id) => valorParaFormula(ctx, id, [...pilha, chave]))
  }
  const bruto = ctx.valores[chave]
  if (Array.isArray(bruto)) return bruto.length
  const s = (bruto ?? '').trim()
  if (c.tipo === 'moeda') return lerMoeda(s)
  if (c.tipo === 'inteiro') return s === '' ? null : Number(digitos(s))
  if (c.tipo === 'data') return lerData(s)
  return s
}

/** valor de um campo calculado (ou digitado), para mostrar no formulário */
export function valorCalculado(ctx: Contexto, chave: string): Valor {
  try {
    return valorParaFormula(ctx, chave)
  } catch {
    return null
  }
}

/** texto final de um campo, já formatado (R$ 1.300,00 · 09/12/2026 · 039.760.493-95) */
export function textoDoCampo(ctx: Contexto, chave: string, filtro?: string): string {
  const c = campoDe(ctx.modelo, chave)
  if (!c) return ''
  let v: Valor
  try {
    v = valorParaFormula(ctx, chave)
  } catch {
    v = null
  }
  if (v == null || v === '') return ''

  switch (filtro) {
    case 'extenso':
      if (c.tipo === 'inteiro') return inteiroPorExtenso(comoNumero(v))
      return reaisPorExtenso(comoNumero(v))
    case 'data_extenso':
      return v instanceof Date ? dataPorExtenso(v) : ''
    case 'maiusculas':
      return textoDoCampo(ctx, chave).toLocaleUpperCase('pt-BR')
    case 'meses': {
      const n = Math.round(comoNumero(v))
      return n === 1 ? 'um mês' : `${inteiroPorExtenso(n)} meses`
    }
    case 'mes_ano':
      return v instanceof Date ? `${MESES[v.getMonth()]} de ${v.getFullYear()}` : ''
    case 'numero':
      return String(comoNumero(v)).replace('.', ',')
  }

  if (v instanceof Date) return dataCurta(v)
  if (typeof v === 'boolean') return v ? 'Sim' : 'Não'
  if (c.tipo === 'moeda') return moeda(comoNumero(v))
  if (c.tipo === 'inteiro') return String(Math.round(comoNumero(v)))
  if (typeof v === 'number') return String(v).replace('.', ',')
  if (c.tipo === 'cpf' || c.tipo === 'cpf_cnpj') return formatarCpfCnpj(v)
  if (c.tipo === 'telefone') return formatarTelefone(v)
  return v
}

/** troca {{campo}}, {{campo|filtro}} e {{campo|filtro|maiusculas}} no texto */
export function preencher(texto: string, ctx: Contexto): string {
  return texto.replace(/\{\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*((?:\|\s*[a-z_]+\s*)*)\}\}/g, (_, chave: string, cadeia: string) => {
    const filtros = cadeia.split('|').map((f) => f.trim()).filter(Boolean)
    const maiusculas = filtros.includes('maiusculas')
    const filtro = filtros.find((f) => f !== 'maiusculas')
    const t = textoDoCampo(ctx, chave, filtro)
    return maiusculas ? t.toLocaleUpperCase('pt-BR') : t
  })
}

/** o bloco entra no contrato? (bloco.se: fórmula ou nome de campo; vazio = entra) */
export function blocoAtivo(b: { se?: string }, ctx: Contexto): boolean {
  if (!b.se) return true
  try {
    return verdadeiro(avaliar(b.se, (id) => valorParaFormula(ctx, id)))
  } catch {
    return false
  }
}

/** linha do quadro opcional some quando o valor fica vazio */
export function linhaVisivel(l: LinhaQuadro, ctx: Contexto): boolean {
  if (!blocoAtivo(l, ctx)) return false
  if (!l.opcional) return true
  return preencher(l.v, ctx).replace(/[\s()—–-]/g, '') !== ''
}

// ------------------------------------------------------------------ conferência

export type Problema = { campo?: string; mensagem: string; bloqueia: boolean }

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/** Confere os campos e as regras do molde. Problemas que bloqueiam impedem gerar o contrato. */
export function conferir(m: Pick<Modelo, 'campos' | 'regras'>, valores: Valores): Problema[] {
  const ctx: Contexto = { modelo: m, valores }
  const out: Problema[] = []
  for (const c of m.campos) {
    if (c.formula) continue
    const bruto = valores[c.chave]
    if (c.tipo === 'tabela') {
      const linhas = (Array.isArray(bruto) ? bruto : []).filter((l) => l.some((x) => x.trim()))
      if (c.obrigatorio && !linhas.length) out.push({ campo: c.chave, mensagem: `Preencha ${c.rotulo}`, bloqueia: true })
      continue
    }
    const s = typeof bruto === 'string' ? bruto.trim() : ''
    if (!s) {
      if (c.obrigatorio) out.push({ campo: c.chave, mensagem: `Preencha ${c.rotulo}`, bloqueia: true })
      continue
    }
    const d = digitos(s)
    if (c.tipo === 'cpf' && !cpfValido(s)) out.push({ campo: c.chave, mensagem: `${c.rotulo}: CPF inválido`, bloqueia: true })
    if (c.tipo === 'cpf_cnpj') {
      const ok = d.length === 11 ? cpfValido(s) : d.length === 14 ? cnpjValido(s) : false
      if (!ok) out.push({ campo: c.chave, mensagem: `${c.rotulo}: CPF ou CNPJ inválido`, bloqueia: true })
    }
    if (c.tipo === 'email' && !EMAIL.test(s)) out.push({ campo: c.chave, mensagem: `${c.rotulo}: e-mail inválido`, bloqueia: true })
    if (c.tipo === 'telefone' && d.length < 10) out.push({ campo: c.chave, mensagem: `${c.rotulo}: telefone incompleto (com DDD)`, bloqueia: true })
    if (c.tipo === 'moeda' && lerMoeda(s) == null) out.push({ campo: c.chave, mensagem: `${c.rotulo}: valor inválido`, bloqueia: true })
    if (c.tipo === 'data' && !lerData(s)) out.push({ campo: c.chave, mensagem: `${c.rotulo}: data inválida`, bloqueia: true })
  }
  for (const r of m.regras ?? []) {
    let ok = true
    try {
      ok = verdadeiro(avaliar(r.condicao, (id) => valorParaFormula(ctx, id)))
    } catch {
      ok = true // regra que não dá para avaliar (campo vazio) não trava
    }
    if (!ok) out.push({ mensagem: r.mensagem, bloqueia: !!r.bloqueia })
  }
  return out
}

/** valores iniciais: padrões do molde + dados do imóvel escolhido */
export function valoresIniciais(
  m: Pick<Modelo, 'campos'>,
  imovel?: { numero?: string | null; predio?: string | null; endereco?: string | null } | null,
  hoje = new Date(),
): Valores {
  const v: Valores = {}
  for (const c of m.campos) {
    if (c.formula) continue
    if (c.tipo === 'tabela') {
      v[c.chave] = [(c.colunas ?? []).map(() => '')]
      continue
    }
    let padrao = c.padrao ?? ''
    if (padrao === 'hoje') padrao = hojeIso(hoje)
    if (imovel && c.origem) padrao = (c.origem === 'numero' ? imovel.numero : c.origem === 'predio' ? imovel.predio : imovel.endereco) ?? padrao
    v[c.chave] = padrao
  }
  return v
}

/** campos do imóvel trocados quando a pessoa escolhe outro imóvel */
export function aplicarImovel(m: Pick<Modelo, 'campos'>, valores: Valores, imovel: { numero?: string | null; predio?: string | null; endereco?: string | null }): Valores {
  const v = { ...valores }
  for (const c of m.campos) {
    if (!c.origem) continue
    const novo = c.origem === 'numero' ? imovel.numero : c.origem === 'predio' ? imovel.predio : imovel.endereco
    if (novo) v[c.chave] = novo
  }
  return v
}

/** Nome do contrato para lista e arquivo: "Prédio - Apto 29 - Maria Souza" */
export function tituloDoContrato(m: Pick<Modelo, 'nome' | 'campos'>, valores: Valores, imovel?: string | null): string {
  const ctx: Contexto = { modelo: m, valores }
  const nomeCampo = m.campos.find((c) => /^(locatario|contratante)(_nome)?$/.test(c.chave) || c.chave === 'nome')
  const nome = nomeCampo ? textoDoCampo(ctx, nomeCampo.chave) : ''
  return [m.nome, imovel, nome].filter((x) => x && String(x).trim()).join(' - ')
}
