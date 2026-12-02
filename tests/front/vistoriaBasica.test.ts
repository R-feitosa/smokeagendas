// Vistoria básica (0018). Rode com: npm run test:front
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ehBasica, estaAberta, faltandoBasica, MODELO_BASICA, rotuloTipo, TIPOS_VISTORIA } from '../../src/lib/vistoria.ts'

test('identifica a vistoria básica pelo modelo', () => {
  assert.equal(ehBasica({ modelo: MODELO_BASICA }), true)
  assert.equal(ehBasica({ modelo: 'saida_v1' }), false)
  assert.equal(ehBasica({ modelo: 'temporada_v1' }), false)
})

test('aberta = qualquer status que não seja concluída (checklist em_andamento, básica aberta)', () => {
  assert.equal(estaAberta({ status: 'em_andamento' }), true)
  assert.equal(estaAberta({ status: 'aberta' }), true)
  assert.equal(estaAberta({ status: 'concluida' }), false)
})

test('básica só conclui com estado geral e ao menos uma foto', () => {
  assert.deepEqual(faltandoBasica({ estado_geral: null }, 0), ['o estado geral do imóvel', 'ao menos uma foto'])
  assert.deepEqual(faltandoBasica({ estado_geral: 'bom' }, 0), ['ao menos uma foto'])
  assert.deepEqual(faltandoBasica({ estado_geral: null }, 2), ['o estado geral do imóvel'])
  assert.deepEqual(faltandoBasica({ estado_geral: 'ruim' }, 1), [])
})

test('tipos da vistoria básica', () => {
  assert.deepEqual(TIPOS_VISTORIA.map(([t]) => t), ['entrada', 'saida', 'rotina'])
  assert.equal(rotuloTipo('saida'), 'Saída')
  assert.equal(rotuloTipo('rotina'), 'Rotina')
})
