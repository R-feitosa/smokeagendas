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

// ---- duração e choque de horário ----

/** Evento do auditório sem término informado ocupa 2 horas */
export const DURACAO_PADRAO_MIN = 120
export const DURACOES_MIN = [30, 60, 90, 120, 180, 240, 360, 480]

type Janela = { id?: string; inicio: string; fim: string | null }

const MIN = 60_000

/** Término efetivo: o informado ou início + duração padrão */
export function fimEfetivo(e: Janela): Date {
  return e.fim ? new Date(e.fim) : new Date(new Date(e.inicio).getTime() + DURACAO_PADRAO_MIN * MIN)
}

/** Duração em minutos (padrão quando não há término) */
export function duracaoMin(e: Janela): number {
  return Math.max(1, Math.round((fimEfetivo(e).getTime() - new Date(e.inicio).getTime()) / MIN))
}

/** Fim a partir do início + duração, em ISO */
export function fimPorDuracao(inicioIso: string, minutos: number): string {
  return new Date(new Date(inicioIso).getTime() + minutos * MIN).toISOString()
}

/** Dois intervalos [início, fim) se sobrepõem? Encostar (um acaba 21:00, outro começa 21:00) não é choque. */
export function sobrepoe(a: Janela, b: Janela): boolean {
  return new Date(a.inicio) < fimEfetivo(b) && new Date(b.inicio) < fimEfetivo(a)
}

/** Eventos do auditório que batem com o horário dado (ignora o próprio, cancelados e concluídos) */
export function conflitos(alvo: Janela, eventos: Evento[]): Evento[] {
  return eventos
    .filter((e) => e.tipo === 'auditorio' && e.status === 'pendente' && e.id !== alvo.id && sobrepoe(alvo, e))
    .sort((a, b) => a.inicio.localeCompare(b.inicio))
}

/** Ids de todos os eventos do auditório que estão em choque com algum outro */
export function idsEmConflito(eventos: Evento[]): Set<string> {
  const aud = eventos.filter((e) => e.tipo === 'auditorio' && e.status === 'pendente')
  const ids = new Set<string>()
  for (let i = 0; i < aud.length; i++)
    for (let j = i + 1; j < aud.length; j++)
      if (sobrepoe(aud[i], aud[j])) {
        ids.add(aud[i].id)
        ids.add(aud[j].id)
      }
  return ids
}

const hhmm = (d: Date) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

/** "19:00–21:00"; se terminar em outro dia: "19:00–01:00 (dia 13)" */
export function faixaHorario(e: Janela): string {
  const ini = new Date(e.inicio)
  const fim = fimEfetivo(e)
  const outroDia = fim.toDateString() !== ini.toDateString()
  return `${hhmm(ini)}–${hhmm(fim)}${outroDia ? ` (dia ${fim.getDate()})` : ''}`
}

/** "30 min", "1 h", "1 h 30", "2 h" */
export function rotuloDuracao(min: number): string {
  const h = Math.floor(min / 60)
  const m = min % 60
  if (!h) return `${m} min`
  return m ? `${h} h ${m}` : `${h} h`
}
