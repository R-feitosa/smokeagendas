import { test } from 'node:test'
import assert from 'node:assert/strict'
import { camposAdiados, novoInicio } from '../../src/lib/adiar.ts'

// horários locais do aparelho (o teste roda com TZ=America/Fortaleza no script, mas não depende disso)
const local = (a: number, m: number, d: number, h: number, min = 0) => new Date(a, m - 1, d, h, min)
const agora = local(2026, 12, 3, 10, 7) // quinta 03/12 10:07

test('+1 hora: compromisso futuro anda 1 hora a partir do horário marcado', () => {
  assert.equal(novoInicio(local(2026, 12, 3, 15).toISOString(), '1h', agora).getTime(), local(2026, 12, 3, 16).getTime())
})

test('+1 hora: compromisso atrasado vai para daqui a 1 hora (arredondado em 5 min)', () => {
  assert.equal(novoInicio(local(2026, 12, 3, 8).toISOString(), '1h', agora).getTime(), local(2026, 12, 3, 11, 10).getTime())
})

test('Amanhã mantém a hora do dia', () => {
  assert.equal(novoInicio(local(2026, 12, 3, 15, 30).toISOString(), 'amanha', agora).getTime(), local(2026, 12, 4, 15, 30).getTime())
  // atrasado de dias atrás: amanhã em relação a hoje, não ao dia antigo
  assert.equal(novoInicio(local(2026, 11, 28, 9).toISOString(), 'amanha', agora).getTime(), local(2026, 12, 4, 9).getTime())
  // marcado para daqui a 3 dias: vai um dia depois dele
  assert.equal(novoInicio(local(2026, 12, 6, 9).toISOString(), 'amanha', agora).getTime(), local(2026, 12, 7, 9).getTime())
})

test('Próxima semana: +7 dias, virando o mês', () => {
  assert.equal(novoInicio(local(2026, 12, 28, 14).toISOString(), 'semana', agora).getTime(), local(2027, 1, 4, 14).getTime())
})

test('com fim, a duração é mantida', () => {
  const c = camposAdiados({ inicio: local(2026, 12, 3, 15).toISOString(), fim: local(2026, 12, 3, 16, 30).toISOString() }, '1h', agora)
  assert.equal(c.inicio, local(2026, 12, 3, 16).toISOString())
  assert.equal(c.fim, local(2026, 12, 3, 17, 30).toISOString())
  assert.equal(camposAdiados({ inicio: local(2026, 12, 3, 15).toISOString(), fim: null }, 'amanha', agora).fim, null)
})
