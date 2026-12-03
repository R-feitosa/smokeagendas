// Valores em reais: exibir e ler o que a pessoa digita (sem dependências, testável no Node).
/** 1234.5 → "R$ 1.234,50" */
export const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

/** "1.234,50" | "35,9" | "35.90" → número (NaN se inválido) */
export function lerValor(txt: string): number {
  const t = txt.trim().replace(/^R\$\s*/i, '')
  if (!t) return NaN
  // com vírgula: ponto é milhar ("1.234,50"); sem vírgula: "1.500" é milhar, "35.90" é decimal
  const milharSemVirgula = /^\d{1,3}(\.\d{3})+$/.test(t)
  const n = t.includes(',') || milharSemVirgula ? Number(t.replace(/\./g, '').replace(',', '.')) : Number(t)
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN
}
