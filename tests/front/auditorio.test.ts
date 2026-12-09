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

import { conflitos, duracaoMin, faixaHorario, fimPorDuracao, idsEmConflito, rotuloDuracao, sobrepoe } from '../../src/lib/auditorio.ts'

const aud = (id: string, ini: Date, fimH?: number) =>
  ({ id, titulo: id, tipo: 'auditorio', status: 'pendente', inicio: ini.toISOString(), fim: fimH == null ? null : new Date(ini.getFullYear(), ini.getMonth(), ini.getDate(), fimH).toISOString() }) as Evento

test('duração: término informado ou 2 h padrão', () => {
  assert.equal(duracaoMin(aud('a', local(12, 18, 19), 22)), 180)
  assert.equal(duracaoMin(aud('b', local(12, 18, 19))), 120)
  assert.equal(fimPorDuracao(local(12, 18, 19).toISOString(), 90), new Date(2026, 11, 18, 20, 30).toISOString())
  assert.equal(rotuloDuracao(30), '30 min')
  assert.equal(rotuloDuracao(90), '1 h 30')
  assert.equal(rotuloDuracao(120), '2 h')
})

test('faixa de horário, inclusive virando o dia', () => {
  assert.equal(faixaHorario(aud('a', local(12, 18, 19), 21)), '19:00–21:00')
  assert.equal(faixaHorario({ inicio: local(12, 18, 23).toISOString(), fim: local(12, 19, 1).toISOString() }), '23:00–01:00 (dia 19)')
})

test('sobreposição: bate quando cruza, não quando só encosta', () => {
  assert.equal(sobrepoe(aud('a', local(12, 18, 19), 21), aud('b', local(12, 18, 20), 22)), true)
  assert.equal(sobrepoe(aud('a', local(12, 18, 19), 21), aud('b', local(12, 18, 21), 23)), false)
  assert.equal(sobrepoe(aud('a', local(12, 18, 19)), aud('b', local(12, 18, 20))), true) // sem fim: 2 h padrão
  assert.equal(sobrepoe(aud('a', local(12, 18, 9), 12), aud('b', local(12, 18, 19), 21)), false)
})

test('conflitos ignoram o próprio, compromissos, cancelados e concluídos', () => {
  const lista = [
    aud('palestra', local(12, 18, 19), 21),
    { ...aud('reunião', local(12, 18, 19), 21), tipo: 'compromisso' } as Evento,
    { ...aud('cancelado', local(12, 18, 19), 21), status: 'cancelado' } as Evento,
    { ...aud('feito', local(12, 18, 19), 21), status: 'concluido' } as Evento,
  ]
  assert.deepEqual(conflitos({ inicio: local(12, 18, 20).toISOString(), fim: local(12, 18, 22).toISOString() }, lista).map((e) => e.id), ['palestra'])
  assert.deepEqual(conflitos({ id: 'palestra', inicio: local(12, 18, 19).toISOString(), fim: local(12, 18, 21).toISOString() }, lista), [])
})

test('idsEmConflito marca os dois lados do choque', () => {
  const ids = idsEmConflito([aud('a', local(12, 18, 19), 21), aud('b', local(12, 18, 20), 22), aud('c', local(12, 18, 9), 11)])
  assert.deepEqual([...ids].sort(), ['a', 'b'])
})
