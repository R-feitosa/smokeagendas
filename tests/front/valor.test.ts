import { test } from 'node:test'
import assert from 'node:assert/strict'
import { brl, lerValor } from '../../src/lib/valor.ts'

test('lerValor entende o jeito brasileiro de digitar', () => {
  assert.equal(lerValor('35,90'), 35.9)
  assert.equal(lerValor('1.234,50'), 1234.5)
  assert.equal(lerValor('R$ 12,5'), 12.5)
  assert.equal(lerValor('80'), 80)
})

test('lerValor: ponto sem vírgula — milhar ("1.500") x decimal ("35.90")', () => {
  assert.equal(lerValor('1.500'), 1500)
  assert.equal(lerValor('12.000'), 12000)
  assert.equal(lerValor('35.90'), 35.9)
  assert.equal(lerValor('35.9'), 35.9)
})

test('lerValor recusa o que não é número', () => {
  assert.ok(Number.isNaN(lerValor('')))
  assert.ok(Number.isNaN(lerValor('abc')))
})

test('brl formata em reais', () => {
  assert.equal(brl(115.9).replace(/\s/g, ' '), 'R$ 115,90')
})
