// Números por extenso em português do Brasil (valores de contrato).

const UNIDADES = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove']
const DEZENAS = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa']
const CENTENAS = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos']

/** 0 < n < 1000 */
function grupo(n: number): string {
  if (n === 100) return 'cem'
  const c = Math.floor(n / 100)
  const r = n % 100
  const partes: string[] = []
  if (c) partes.push(CENTENAS[c])
  if (r) {
    if (r < 20) partes.push(UNIDADES[r])
    else {
      const d = Math.floor(r / 10)
      const u = r % 10
      partes.push(u ? `${DEZENAS[d]} e ${UNIDADES[u]}` : DEZENAS[d])
    }
  }
  return partes.join(' e ')
}

const ESCALAS: [string, string][] = [
  ['', ''],
  ['mil', 'mil'],
  ['milhão', 'milhões'],
  ['bilhão', 'bilhões'],
]

/** Inteiro por extenso: 1320 → "mil trezentos e vinte"; 2000 → "dois mil". */
export function inteiroPorExtenso(n: number): string {
  n = Math.floor(Math.abs(n))
  if (n === 0) return 'zero'
  const grupos: number[] = []
  while (n > 0) {
    grupos.push(n % 1000)
    n = Math.floor(n / 1000)
  }
  const partes: { texto: string; valor: number }[] = []
  for (let i = grupos.length - 1; i >= 0; i--) {
    const g = grupos[i]
    if (!g) continue
    let texto: string
    if (i === 0) texto = grupo(g)
    else if (i === 1) texto = g === 1 ? 'mil' : `${grupo(g)} mil`
    else texto = `${grupo(g)} ${g === 1 ? ESCALAS[i][0] : ESCALAS[i][1]}`
    partes.push({ texto, valor: g })
  }
  // "e" antes do último grupo quando ele é < 100 ou centena redonda: "mil e trezentos", "mil trezentos e vinte"
  return partes
    .map((p, i) => {
      if (i === 0) return p.texto
      const ultimo = i === partes.length - 1
      const comE = ultimo && (p.valor < 100 || p.valor % 100 === 0)
      return `${comE ? 'e ' : ''}${p.texto}`
    })
    .join(' ')
}

/** Valor em reais por extenso: 1300 → "mil e trezentos reais"; 158.4 → "cento e cinquenta e oito reais e quarenta centavos". */
export function reaisPorExtenso(valor: number): string {
  const centavosTotais = Math.round(Math.abs(valor) * 100)
  const reais = Math.floor(centavosTotais / 100)
  const centavos = centavosTotais % 100
  const partes: string[] = []
  if (reais) {
    const txt = inteiroPorExtenso(reais)
    // "um milhão de reais", "dois milhões de reais" (sem grupos menores depois)
    const de = reais >= 1_000_000 && reais % 1_000_000 === 0 ? ' de' : ''
    partes.push(`${txt}${de} ${reais === 1 ? 'real' : 'reais'}`)
  }
  if (centavos) partes.push(`${inteiroPorExtenso(centavos)} ${centavos === 1 ? 'centavo' : 'centavos'}`)
  if (!partes.length) return 'zero real'
  return partes.join(' e ')
}
