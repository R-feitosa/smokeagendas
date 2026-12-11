import { test } from 'node:test'
import assert from 'node:assert/strict'
import { diasCitados, falaPedeRepeticao, mesmoDiaNoFuturo, outrosDiasDoMes } from '../../src/lib/fala.ts'

const local = (a: number, m: number, d: number, h = 9, min = 0) => new Date(a, m - 1, d, h, min)
const agora = local(2026, 12, 11, 15)

test('repetição só quando a fala pede', () => {
  assert.equal(falaPedeRepeticao('Revisão do caixa toda segunda às 8h'), true)
  assert.equal(falaPedeRepeticao('pagar o aluguel todo mês dia 5'), true)
  assert.equal(falaPedeRepeticao('reunião a cada 15 dias'), true)
  assert.equal(falaPedeRepeticao('Criei um evento nos dias 11 e 25 de fevereiro no auditório às 9 horas da manhã'), false)
  assert.equal(falaPedeRepeticao('evento doutor Michael Felipe dia 28 de janeiro de 2027 das 6h30 às 9h30 da noite'), false)
  assert.equal(falaPedeRepeticao(null), false)
})

test('data no passado: mesmo dia no próximo ano', () => {
  assert.equal(mesmoDiaNoFuturo(local(2026, 2, 11).toISOString(), agora), local(2027, 2, 11).toISOString())
  assert.equal(mesmoDiaNoFuturo(local(2027, 2, 11).toISOString(), agora), null)
})

test('dias citados juntos', () => {
  assert.deepEqual(diasCitados('Criei um evento nos dias 11 e 25 de fevereiro no auditório'), [11, 25])
  assert.deepEqual(diasCitados('treinamento dia 4, 18 e 25 de março'), [4, 18, 25])
  assert.deepEqual(diasCitados('reunião dia 12 às 14h'), [])
  assert.deepEqual(diasCitados('dia 28 de janeiro e 11 de fevereiro'), [])
  assert.deepEqual(diasCitados('audiência dia 3 às 9h e 15h'), [])
})

test('outros dias no mesmo mês e hora, sem o próprio nem os que já passaram', () => {
  assert.deepEqual(outrosDiasDoMes(local(2027, 2, 11).toISOString(), [11, 25], agora), [local(2027, 2, 25).toISOString()])
  assert.deepEqual(outrosDiasDoMes(local(2027, 2, 25).toISOString(), [11, 25], agora), [local(2027, 2, 11).toISOString()])
  assert.deepEqual(outrosDiasDoMes(local(2027, 2, 11).toISOString(), [11, 30], agora), []) // 30/02 não existe
  assert.deepEqual(outrosDiasDoMes(local(2026, 12, 20).toISOString(), [5, 20], agora), []) // 05/12 já passou
})

import { inicioSugerido } from '../../src/lib/datas.ts'

test('novo compromisso à mão: hoje → próxima hora cheia; outro dia → 09:00', () => {
  assert.equal(inicioSugerido(local(2026, 12, 11, 0), local(2026, 12, 11, 14, 20)).getTime(), local(2026, 12, 11, 15).getTime())
  assert.equal(inicioSugerido(local(2026, 12, 18, 0), local(2026, 12, 11, 14, 20)).getTime(), local(2026, 12, 18, 9).getTime())
})
