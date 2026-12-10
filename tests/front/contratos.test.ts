import { test } from 'node:test'
import assert from 'node:assert/strict'
import { inteiroPorExtenso, reaisPorExtenso } from '../../src/lib/contratos/extenso.ts'
import {
  avaliar,
  blocoAtivo,
  cnpjValido,
  conferir,
  cpfValido,
  formatarCpfCnpj,
  formatarTelefone,
  lerMoeda,
  linhaVisivel,
  preencher,
  telefoneWhats,
  tituloDoContrato,
  valoresIniciais,
  aplicarImovel,
  type Modelo,
} from '../../src/lib/contratos/modelo.ts'

test('valor por extenso (casos dos contratos reais)', () => {
  assert.equal(reaisPorExtenso(650), 'seiscentos e cinquenta reais')
  assert.equal(reaisPorExtenso(1300), 'mil e trezentos reais')
  assert.equal(reaisPorExtenso(1320), 'mil trezentos e vinte reais')
  assert.equal(reaisPorExtenso(2000), 'dois mil reais')
  assert.equal(reaisPorExtenso(500), 'quinhentos reais')
  assert.equal(reaisPorExtenso(100), 'cem reais')
  assert.equal(reaisPorExtenso(150), 'cento e cinquenta reais')
  assert.equal(reaisPorExtenso(158.4), 'cento e cinquenta e oito reais e quarenta centavos')
  assert.equal(reaisPorExtenso(950.4), 'novecentos e cinquenta reais e quarenta centavos')
  assert.equal(reaisPorExtenso(1), 'um real')
  assert.equal(reaisPorExtenso(0.5), 'cinquenta centavos')
  assert.equal(reaisPorExtenso(1_000_000), 'um milhão de reais')
  assert.equal(reaisPorExtenso(2_500_000), 'dois milhões e quinhentos mil reais')
  assert.equal(reaisPorExtenso(21_000), 'vinte e um mil reais')
  assert.equal(reaisPorExtenso(101_015), 'cento e um mil e quinze reais')
})

test('inteiro por extenso', () => {
  assert.equal(inteiroPorExtenso(10), 'dez')
  assert.equal(inteiroPorExtenso(80), 'oitenta')
  assert.equal(inteiroPorExtenso(1100), 'mil e cem')
  assert.equal(inteiroPorExtenso(2026), 'dois mil e vinte e seis')
})

test('lê valores do jeito que a pessoa digita', () => {
  assert.equal(lerMoeda('1.300,00'), 1300)
  assert.equal(lerMoeda('1300'), 1300)
  assert.equal(lerMoeda('1.300'), 1300)
  assert.equal(lerMoeda('R$ 650,5'), 650.5)
  assert.equal(lerMoeda('158.40'), 158.4)
  assert.equal(lerMoeda(''), null)
  assert.equal(lerMoeda('abc'), null)
})

test('CPF, CNPJ e telefone', () => {
  assert.equal(cpfValido('529.982.247-25'), true)
  assert.equal(cpfValido('529.982.247-24'), false)
  assert.equal(cpfValido('111.111.111-11'), false)
  assert.equal(cnpjValido('11.222.333/0001-81'), true)
  assert.equal(cnpjValido('11.222.333/0001-80'), false)
  assert.equal(formatarCpfCnpj('52998224725'), '529.982.247-25')
  assert.equal(formatarCpfCnpj('11222333000181'), '11.222.333/0001-81')
  assert.equal(formatarTelefone('88999990000'), '(88) 99999-0000')
  assert.equal(telefoneWhats('(88) 99999-0000'), '5588999990000')
  assert.equal(telefoneWhats('123'), null)
})

test('fórmulas: contas, datas e comparações', () => {
  const v: Record<string, unknown> = { a: 650, b: 2, e: new Date(2026, 11, 11, 12), s: new Date(2026, 11, 13, 12), t: 'x', z: '' }
  const ler = (id: string) => (v[id] ?? null) as never
  assert.equal(avaliar('a * b', ler), 1300)
  assert.equal(avaliar('(a + 50) / 2', ler), 350)
  assert.equal(avaliar('dias(e, s)', ler), 2)
  assert.equal(avaliar('dias(e, s) <= 90 && a > 100', ler), true)
  assert.equal(avaliar('vazio(z) || vazio(t)', ler), true)
  assert.equal(avaliar("t == 'x'", ler), true)
  assert.throws(() => avaliar('a +', ler))
  assert.throws(() => avaliar('desconhecida(a)', ler))
})

const modelo: Pick<Modelo, 'nome' | 'campos' | 'regras'> = {
  nome: 'Serra',
  campos: [
    { chave: 'locatario_nome', rotulo: 'Nome', tipo: 'texto', obrigatorio: true },
    { chave: 'locatario_cpf', rotulo: 'CPF', tipo: 'cpf', obrigatorio: true },
    { chave: 'email', rotulo: 'E-mail', tipo: 'email' },
    { chave: 'imovel', rotulo: 'Imóvel', tipo: 'texto', origem: 'predio' },
    { chave: 'diaria', rotulo: 'Diária', tipo: 'moeda', obrigatorio: true },
    { chave: 'entrada', rotulo: 'Entrada', tipo: 'data', obrigatorio: true },
    { chave: 'saida', rotulo: 'Saída', tipo: 'data', obrigatorio: true },
    { chave: 'diarias', rotulo: 'Diárias', tipo: 'inteiro', formula: 'dias(entrada, saida)' },
    { chave: 'total', rotulo: 'Total', tipo: 'moeda', formula: 'diaria * diarias' },
    { chave: 'sinal', rotulo: 'Sinal', tipo: 'moeda', formula: 'total / 2' },
    { chave: 'ocupantes', rotulo: 'Ocupantes', tipo: 'texto_longo' },
    { chave: 'data_contrato', rotulo: 'Data', tipo: 'data', padrao: 'hoje' },
  ],
  regras: [
    { condicao: 'dias(entrada, saida) > 0', mensagem: 'A saída precisa ser depois da entrada', bloqueia: true },
    { condicao: 'dias(entrada, saida) <= 90', mensagem: 'Mais de 90 dias deixa de ser temporada (art. 48 da Lei 8.245/91)' },
  ],
}

const preenchido = {
  locatario_nome: 'Fulano de Tal',
  locatario_cpf: '52998224725',
  email: '',
  imovel: 'Casa da Serra',
  diaria: '650',
  entrada: '2026-12-11',
  saida: '2026-12-13',
  ocupantes: '',
  data_contrato: '2026-12-10',
}

test('preenche o texto com valores formatados e por extenso', () => {
  const ctx = { modelo, valores: preenchido }
  assert.equal(
    preencher('{{locatario_nome|maiusculas}}, CPF {{locatario_cpf}}: {{diarias}} diárias, total {{total}} ({{total|extenso}}), sinal {{sinal}}.', ctx),
    'FULANO DE TAL, CPF 529.982.247-25: 2 diárias, total R$ 1.300,00 (mil e trezentos reais), sinal R$ 650,00.',
  )
  assert.equal(preencher('Sobral/CE, {{data_contrato|data_extenso}}. Entrada {{entrada}}.', ctx), 'Sobral/CE, 10 de dezembro de 2026. Entrada 11/12/2026.')
  assert.equal(preencher('{{campo_que_nao_existe}}x', ctx), 'x')
})

test('blocos e linhas condicionais', () => {
  const ctx = { modelo, valores: preenchido }
  assert.equal(blocoAtivo({ se: 'ocupantes' }, ctx), false)
  assert.equal(blocoAtivo({ se: 'locatario_nome' }, ctx), true)
  assert.equal(blocoAtivo({}, ctx), true)
  assert.equal(linhaVisivel({ r: 'E-mail', v: '{{email}}', opcional: true }, ctx), false)
  assert.equal(linhaVisivel({ r: 'Nome', v: '{{locatario_nome}}', opcional: true }, ctx), true)
  assert.equal(linhaVisivel({ r: 'E-mail', v: '{{email}}' }, ctx), true)
})

test('conferência: obrigatórios, CPF inválido e regras do molde', () => {
  assert.deepEqual(conferir(modelo, preenchido), [])
  const ruim = conferir(modelo, { ...preenchido, locatario_cpf: '123', email: 'sem-arroba', saida: '2026-12-11' })
  const msgs = ruim.map((p) => p.mensagem)
  assert.ok(msgs.includes('CPF: CPF inválido'))
  assert.ok(msgs.includes('E-mail: e-mail inválido'))
  assert.ok(ruim.some((p) => p.mensagem.startsWith('A saída') && p.bloqueia))
  const longa = conferir(modelo, { ...preenchido, saida: '2027-04-30' })
  assert.equal(longa.length, 1)
  assert.equal(longa[0].bloqueia, false) // só avisa
  const vazio = conferir(modelo, {})
  assert.ok(vazio.filter((p) => p.bloqueia).length >= 5)
})

test('valores iniciais trazem o padrão e os dados do imóvel', () => {
  const v = valoresIniciais(modelo, { predio: 'Casa da Serra' }, new Date(2026, 11, 10))
  assert.equal(v.imovel, 'Casa da Serra')
  assert.equal(v.data_contrato, '2026-12-10')
  assert.equal('total' in v, false) // calculado não é digitado
  assert.equal(aplicarImovel(modelo, v, { predio: 'Outra casa' }).imovel, 'Outra casa')
})

test('título do contrato junta molde, imóvel e nome', () => {
  assert.equal(tituloDoContrato(modelo, preenchido, 'Casa da Serra'), 'Serra - Casa da Serra - Fulano de Tal')
  assert.equal(tituloDoContrato(modelo, {}, null), 'Serra')
})

test('filtros em cadeia: meses, mês/ano e maiúsculas; linha do quadro com condição', () => {
  const m = {
    campos: [
      { chave: 'n', rotulo: 'Meses', tipo: 'inteiro' as const },
      { chave: 'd', rotulo: 'Data', tipo: 'data' as const },
      { chave: 'rep', rotulo: 'Representante', tipo: 'texto' as const },
    ],
  }
  const ctx = (n: string, rep = '') => ({ modelo: m, valores: { n, d: '2025-07-15', rep } })
  assert.equal(preencher('{{n|meses}}', ctx('1')), 'um mês')
  assert.equal(preencher('{{n|meses|maiusculas}}', ctx('2')), 'DOIS MESES')
  assert.equal(preencher('MÊS DE {{d|mes_ano|maiusculas}}', ctx('1')), 'MÊS DE JULHO DE 2025')
  assert.equal(preencher('{{ rep | maiusculas }}', ctx('1', 'Ana')), 'ANA')
  assert.equal(linhaVisivel({ r: 'Rep', v: '{{rep}}', se: 'rep' }, ctx('1')), false)
  assert.equal(linhaVisivel({ r: 'Rep', v: '{{rep}}', se: 'rep' }, ctx('1', 'Ana')), true)
})
