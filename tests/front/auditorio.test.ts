import { test } from 'node:test'
import assert from 'node:assert/strict'
import { aplicarFiltroTipo, diasAte, falaDeAuditorio, quandoFalta, resumoAuditorio, tipoDaFala } from '../../src/lib/auditorio.ts'
import type { Evento } from '../../src/lib/types.ts'

const ev = (titulo: string, inicio: Date, tipo: Evento['tipo'] = 'compromisso', status: Evento['status'] = 'pendente') =>
  ({ id: titulo, titulo, inicio: inicio.toISOString(), tipo, status }) as Evento
const local = (m: number, d: number, h: number) => new Date(2026, m - 1, d, h)
const agora = local(12, 9, 10) // quarta 09/12 10:00

test('fala com "auditório" (com ou sem acento, maiúscula) vira evento', () => {
  assert.equal(falaDeAuditorio('Palestra no auditório dia 18 às 19h'), true)
  assert.equal(falaDeAuditorio('EVENTO NO AUDITORIO sexta'), true)
  assert.equal(tipoDaFala('treinamento da equipe no Auditório amanhã'), 'auditorio')
})

test('fala sem auditório continua compromisso', () => {
  assert.equal(tipoDaFala('Reunião com o cliente sexta às 15h'), 'compromisso')
  assert.equal(tipoDaFala('auditoria fiscal amanhã às 9h'), 'compromisso')
  assert.equal(tipoDaFala(null), 'compromisso')
})

test('resumo: próximo evento futuro do auditório e total agendado', () => {
  const r = resumoAuditorio(
    [
      ev('passado', local(12, 8, 19), 'auditorio'),
      ev('reunião', local(12, 10, 9)),
      ev('palestra', local(12, 18, 19), 'auditorio'),
      ev('workshop', local(12, 12, 14), 'auditorio'),
      ev('cancelado', local(12, 11, 8), 'auditorio', 'cancelado'),
    ],
    agora,
  )
  assert.equal(r.proximo?.titulo, 'workshop')
  assert.equal(r.total, 2)
})

test('resumo vazio quando não há evento', () => {
  assert.deepEqual(resumoAuditorio([ev('reunião', local(12, 10, 9))], agora), { proximo: null, total: 0 })
})

test('quanto falta em dias de calendário', () => {
  assert.equal(quandoFalta(local(12, 9, 19).toISOString(), agora), 'Hoje')
  assert.equal(quandoFalta(local(12, 10, 8).toISOString(), agora), 'Amanhã')
  assert.equal(quandoFalta(local(12, 18, 19).toISOString(), agora), 'Em 9 dias')
  assert.equal(diasAte(local(1, 5, 9).toISOString().replace('2026', '2027'), agora), 27)
})

test('filtro do calendário: todos, só compromissos, só auditório', () => {
  const evs = [ev('a', agora), ev('b', agora, 'auditorio'), { ...ev('c', agora), tipo: undefined } as unknown as Evento]
  assert.equal(aplicarFiltroTipo(evs, 'todos').length, 3)
  assert.deepEqual(aplicarFiltroTipo(evs, 'auditorio').map((e) => e.titulo), ['b'])
  assert.deepEqual(aplicarFiltroTipo(evs, 'compromissos').map((e) => e.titulo), ['a', 'c'])
})
