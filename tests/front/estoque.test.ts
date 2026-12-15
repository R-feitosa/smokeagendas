import { test } from 'node:test'
import assert from 'node:assert/strict'
import { descreverMovimento, estoqueBaixo, lerQuantidade, ordenarItens, qtd, qtdComUnidade } from '../../src/lib/estoqueRegras.ts'

test('lê o que a pessoa digita', () => {
  assert.equal(lerQuantidade('3'), 3)
  assert.equal(lerQuantidade(' 2,5 '), 2.5)
  assert.equal(lerQuantidade('1.25'), 1.25)
  assert.equal(lerQuantidade('0'), 0)
  assert.ok(Number.isNaN(lerQuantidade('')))
  assert.ok(Number.isNaN(lerQuantidade('-1')))
  assert.ok(Number.isNaN(lerQuantidade('1,234')))
  assert.ok(Number.isNaN(lerQuantidade('abc')))
})

test('mostra quantidade com unidade', () => {
  assert.equal(qtd(3), '3')
  assert.equal(qtd(2.5), '2,5')
  assert.equal(qtdComUnidade(0.25, 'm'), '0,25 m')
})

test('estoque baixo só com mínimo informado', () => {
  assert.equal(estoqueBaixo({ quantidade: 2, minimo: 2 }), true)
  assert.equal(estoqueBaixo({ quantidade: 3, minimo: 2 }), false)
  assert.equal(estoqueBaixo({ quantidade: 0, minimo: null }), false)
})

test('ordena zerados, depois baixos, depois por nome', () => {
  const l = ordenarItens([
    { nome: 'Cimento', quantidade: 10, minimo: null },
    { nome: 'Areia', quantidade: 1, minimo: 2 },
    { nome: 'Tinta', quantidade: 0, minimo: null },
    { nome: 'Broxa', quantidade: 5, minimo: null },
  ])
  assert.deepEqual(l.map((i) => i.nome), ['Tinta', 'Areia', 'Broxa', 'Cimento'])
})

test('descreve os movimentos', () => {
  assert.equal(descreverMovimento({ tipo: 'entrada', quantidade: 10, os_id: null, vistoria_id: null, obs: 'Saldo inicial' }, 'un'), 'Entrada de 10 un · Saldo inicial')
  assert.equal(descreverMovimento({ tipo: 'uso', quantidade: 2, os_id: 'x', vistoria_id: null, obs: null }, 'un'), 'Usado 2 un numa OS')
  assert.equal(descreverMovimento({ tipo: 'uso', quantidade: 1, os_id: null, vistoria_id: 'v', obs: null }, 'saco'), 'Usado 1 saco numa vistoria')
  assert.equal(descreverMovimento({ tipo: 'ajuste', quantidade: -2, os_id: null, vistoria_id: null, obs: 'Contagem' }, 'm'), 'Contagem: −2 m')
})
