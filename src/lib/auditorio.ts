/**
 * Eventos do auditório do escritório (eventos.tipo = 'auditorio', migration 0023).
 * Agendados pelo botão de gravar: a fala que cita "auditório" já chega marcada como evento.
 */
import type { Evento, TipoEvento } from './types'

const normalizar = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** A fala é de um evento no auditório? ("palestra no auditório dia 12 às 19h") */
export function falaDeAuditorio(transcricao: string | null | undefined): boolean {
  if (!transcricao) return false
  return /\baudit[oó]rio\b/.test(normalizar(transcricao).replace(/[^a-z0-9]+/g, ' '))
}

/** Tipo sugerido para o rascunho a partir do que foi dito */
export function tipoDaFala(transcricao: string | null | undefined): TipoEvento {
  return falaDeAuditorio(transcricao) ? 'auditorio' : 'compromisso'
}

/** Próximo evento do auditório ainda por acontecer + quantos há agendados a partir de agora */
export function resumoAuditorio(eventos: Evento[], agora = new Date()): { proximo: Evento | null; total: number } {
  const futuros = eventos
    .filter((e) => e.tipo === 'auditorio' && e.status === 'pendente' && new Date(e.inicio) >= agora)
    .sort((a, b) => a.inicio.localeCompare(b.inicio))
  return { proximo: futuros[0] ?? null, total: futuros.length }
}

const inicioDoDia = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())

/** Daqui a quantos dias (de calendário): 0 = hoje */
export function diasAte(iso: string, agora = new Date()): number {
  return Math.round((inicioDoDia(new Date(iso)).getTime() - inicioDoDia(agora).getTime()) / 86_400_000)
}

/** "Hoje", "Amanhã", "Em 3 dias", "Em 12 dias" */
export function quandoFalta(iso: string, agora = new Date()): string {
  const n = diasAte(iso, agora)
  return n <= 0 ? 'Hoje' : n === 1 ? 'Amanhã' : `Em ${n} dias`
}

/** "sex., 12/12/2026 às 19:00" no fuso do aparelho */
export function dataDoEvento(iso: string): string {
  const d = new Date(iso)
  const dia = d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' })
  const h = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  return `${dia} às ${h}`
}

// ---- filtro do calendário: Todos | Compromissos | Auditório (lembrado no aparelho) ----
export type FiltroTipo = 'todos' | 'compromissos' | 'auditorio'

export function aplicarFiltroTipo(evs: Evento[], filtro: FiltroTipo): Evento[] {
  if (filtro === 'todos') return evs
  return evs.filter((e) => (filtro === 'auditorio' ? e.tipo === 'auditorio' : e.tipo !== 'auditorio'))
}
