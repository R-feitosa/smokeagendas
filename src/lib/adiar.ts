/**
 * Adiar um compromisso: calcula o novo horário a partir da opção tocada.
 * Regra: adia a partir do horário marcado; se esse horário já passou, adia a partir de agora
 * (adiar uma tarefa atrasada "1 hora" é daqui a 1 hora, não 1 hora depois do atraso).
 * "Amanhã" e "Próxima semana" mantêm a hora do dia do compromisso.
 */
export type OpcaoAdiar = '1h' | 'amanha' | 'semana'

export const OPCOES_ADIAR: { id: OpcaoAdiar; rotulo: string }[] = [
  { id: '1h', rotulo: '+1 hora' },
  { id: 'amanha', rotulo: 'Amanhã' },
  { id: 'semana', rotulo: 'Próxima semana' },
]

const HORA = 3_600_000

/** arredonda para cima no próximo múltiplo de 5 min (horário "redondo" na agenda) */
function arredondar5(ms: number): number {
  const passo = 5 * 60_000
  return Math.ceil(ms / passo) * passo
}

export function novoInicio(inicioIso: string, opcao: OpcaoAdiar, agora = new Date()): Date {
  const inicio = new Date(inicioIso)
  const atrasado = inicio.getTime() < agora.getTime()

  if (opcao === '1h') {
    return new Date(atrasado ? arredondar5(agora.getTime() + HORA) : inicio.getTime() + HORA)
  }

  const dias = opcao === 'amanha' ? 1 : 7
  // base: o dia do compromisso, ou hoje se ele ficou para trás; mantém hora e minuto
  const base = new Date(inicio)
  if (atrasado) base.setFullYear(agora.getFullYear(), agora.getMonth(), agora.getDate())
  base.setDate(base.getDate() + dias)
  return base
}

/** Campos a gravar: novo início e, se houver fim, o fim desloca junto (mantém a duração). */
export function camposAdiados(
  evento: { inicio: string; fim: string | null },
  opcao: OpcaoAdiar,
  agora = new Date(),
): { inicio: string; fim: string | null } {
  const inicio = novoInicio(evento.inicio, opcao, agora)
  const delta = inicio.getTime() - new Date(evento.inicio).getTime()
  return {
    inicio: inicio.toISOString(),
    fim: evento.fim ? new Date(new Date(evento.fim).getTime() + delta).toISOString() : null,
  }
}
