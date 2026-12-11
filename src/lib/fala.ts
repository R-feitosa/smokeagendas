/**
 * Conferências sobre o que a IA entendeu da fala (a IA erra; o app confere antes de salvar).
 * - repetição só quando a pessoa pede ("todo mês", "toda semana", "cada segunda"…)
 * - data no passado: oferece o mesmo dia no próximo ano em que ainda não passou
 * - "dias 11 e 25": um evento para cada dia citado
 */
const normalizar = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** A fala pede repetição? (sem isso, "repete" vem desligado) */
export function falaPedeRepeticao(transcricao: string | null | undefined): boolean {
  if (!transcricao) return false
  const t = ` ${normalizar(transcricao).replace(/[^a-z0-9]+/g, ' ')} `
  return /\s(todo|toda|todos|todas|cada|diariamente|semanalmente|mensalmente|repete|repetir|repetindo|sempre)\s/.test(t)
}

/** Mesmo dia/hora, empurrado de ano em ano até ficar no futuro (null se já é futuro) */
export function mesmoDiaNoFuturo(iso: string, agora = new Date()): string | null {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime()) || d >= agora) return null
  for (let i = 0; i < 3 && d < agora; i++) d.setFullYear(d.getFullYear() + 1)
  return d >= agora ? d.toISOString() : null
}

/**
 * Dias do mês citados juntos na fala: "dias 11 e 25", "dia 4, 18 e 25" → [11, 25] / [4, 18, 25].
 * Só quando vêm em sequência (sem mês no meio), para não misturar meses diferentes.
 */
export function diasCitados(transcricao: string | null | undefined): number[] {
  if (!transcricao) return []
  const t = normalizar(transcricao)
  const m = t.match(/\bdias?\s+(\d{1,2}(?:\s*,\s*\d{1,2})*\s+e\s+\d{1,2})\b/)
  if (!m) return []
  const dias = m[1].split(/\s*,\s*|\s+e\s+/).map(Number).filter((n) => n >= 1 && n <= 31)
  return [...new Set(dias)]
}

/**
 * Outros dias citados, no mesmo mês/ano e hora do início escolhido (ignora o próprio,
 * os que não existem no mês e os que já passaram). Devolve os inícios em ISO.
 */
export function outrosDiasDoMes(inicioIso: string, dias: number[], agora = new Date()): string[] {
  const base = new Date(inicioIso)
  if (Number.isNaN(base.getTime())) return []
  return dias
    .filter((n) => n !== base.getDate())
    .map((n) => {
      const d = new Date(base)
      d.setDate(n)
      return d.getMonth() === base.getMonth() ? d : null
    })
    .filter((d): d is Date => !!d && d >= agora)
    .sort((a, b) => a.getTime() - b.getTime())
    .map((d) => d.toISOString())
}
