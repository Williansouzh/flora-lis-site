import { describe, expect, it } from 'vitest'
import { csvFile } from '@/lib/utils/csv'
import { cents, parseProductsCsv, type ImportMessages } from './import-csv'

const MESSAGES: ImportMessages = {
  name: 'nome',
  category: (value, options) => `categoria "${value}" (use ${options})`,
  price: (value) => `preco "${value}"`,
  stock: (value) => `estoque "${value}"`,
  ncm: 'ncm',
  cest: 'cest',
  origem: 'origem',
  cfop: 'cfop',
}

const LABELS = { cartoes: 'Cartões', buques: 'Buquês' }

/** O cabeçalho que `app/api/admin/exports/products` escreve, na ordem. */
const EXPORT_HEADERS = [
  'ID', 'Slug', 'SKU', 'Código de barras', 'Nome', 'Categoria', 'Preço',
  'Promocional', 'Custo', 'Estoque', 'Estoque baixo', 'Ativo', 'Destaque',
  'NCM', 'CEST', 'Origem', 'CFOP', 'CSOSN', 'CST', 'Unidade', 'Imagens',
  'Variações', 'Descrição curta', 'Descrição',
]

/** Uma linha no formato da exportação, com os campos fiscais em branco. */
const exportRow = (overrides: Record<number, string> = {}) => {
  const row = [
    '6a6b5f8c37a10cbfc54882eb', 'cartao-borboleta', '', '', 'Cartão Borboleta',
    'cartoes', '22,00', '', '9,00', '32', '3', 'Sim', 'Sim',
    '', '', '', '', '', '', 'UN', '/img/a.png', '',
    'Resumo do cartão.', 'Descrição longa do cartão.',
  ]
  for (const [index, value] of Object.entries(overrides)) row[Number(index)] = value
  return row
}

const parseExport = (rows: string[][]) =>
  parseProductsCsv(csvFile(EXPORT_HEADERS, rows), LABELS, MESSAGES)

describe('parseProductsCsv — o arquivo que a própria exportação gera', () => {
  /*
   * O relato original: toda linha de um CSV exportado de outra loja acusava
   * "Categoria inválida · Preço inválido · NCM inválido · CEST inválido ·
   * Origem inválida · CFOP inválido". Este é o teste que segura os seis.
   */
  it('importa sem nenhum erro', () => {
    const [row] = parseExport([exportRow()])
    expect(row.errors).toEqual([])
  })

  /*
   * Os quatro erros fiscais vinham de colunas EM BRANCO: `csvCell` escreve o
   * campo vazio como `""`, e o parser antigo devolvia o caractere `"` — que
   * não casa com nenhum dos regex e por isso era "inválido".
   */
  it('lê campo fiscal em branco como vazio, e não como aspa', () => {
    const [row] = parseExport([exportRow()])
    expect([row.ncm, row.cest, row.origem, row.cfop]).toEqual(['', '', '', ''])
  })

  /*
   * O cabeçalho da exportação é o rótulo humano (`Preço`), e a importação
   * procurava a chave técnica (`preco`). Coluna não encontrada devolvia vazio,
   * vazio virava zero, e zero é "Preço inválido".
   */
  it('encontra as colunas pelo rótulo acentuado', () => {
    const [row] = parseExport([exportRow()])

    expect(row.price).toBe(2200)
    expect(row.cost).toBe(900)
    expect(row.shortDescription).toBe('Resumo do cartão.')
    expect(row.description).toBe('Descrição longa do cartão.')
  })

  it('aceita também o cabeçalho técnico do modelo', () => {
    const [row] = parseProductsCsv(
      'nome;categoria;preco;estoque;descricao_curta\n' +
        '"Buquê";buques;"149,90";5;"Um resumo qualquer."',
      LABELS,
      MESSAGES,
    )
    expect(row.errors).toEqual([])
    expect(row.price).toBe(14990)
  })

  /*
   * A exportação escrevia a categoria TRADUZIDA. Corrigido na origem, mas os
   * arquivos já exportados precisam continuar entrando.
   */
  it('aceita a categoria pelo rótulo traduzido do painel', () => {
    const [row] = parseExport([exportRow({ 5: 'Cartões' })])

    expect(row.errors).toEqual([])
    expect(row.category).toBe('cartoes')
  })

  /*
   * O arquivo do relato foi exportado com o painel em INGLÊS: a coluna trazia
   * `Cards`, `Bouquets`, `Events`, `Gifts`. 45 das 51 linhas eram recusadas
   * por isso, e a mensagem não dava pista nenhuma de que o problema era o
   * idioma em que o próprio painel havia escrito o arquivo.
   */
  it.each([
    ['Cards', 'cartoes'],
    ['Bouquets', 'buques'],
    ['Events', 'eventos'],
    ['Gifts', 'presentes'],
  ])('aceita a categoria exportada em inglês: %s', (escrito, esperado) => {
    const [row] = parseExport([exportRow({ 5: escrito })])

    expect(row.errors).toEqual([])
    expect(row.category).toBe(esperado)
  })

  it('cita o valor recusado e as opções na mensagem de categoria', () => {
    const [row] = parseExport([exportRow({ 5: 'Categoria inexistente' })])

    expect(row.errors).toEqual([
      'categoria "Categoria inexistente" (use romance, buques, eventos, presentes, cartoes)',
    ])
  })

  it('cita o valor recusado na mensagem de preço', () => {
    const [row] = parseExport([exportRow({ 6: 'grátis' })])
    expect(row.errors).toEqual(['preco "grátis"'])
  })

  /*
   * Round-trip: sem isto, importar de volta o próprio backup zerava o preço
   * promocional, o destaque, o limite de estoque baixo e TODAS as variações —
   * calado, porque a importação nem lia essas colunas.
   */
  it('preserva promocional, destaque, limite de estoque e variações', () => {
    const [row] = parseExport([
      exportRow({ 7: '19,00', 10: '7', 12: 'Sim', 21: 'Pequeno:49,90 | Grande:79,90' }),
    ])

    expect(row.discountPrice).toBe(1900)
    expect(row.lowStockThreshold).toBe(7)
    expect(row.featured).toBe(true)
    expect(row.variants).toEqual([
      { label: 'Pequeno', price: 4990 },
      { label: 'Grande', price: 7990 },
    ])
  })

  it('separa as várias imagens da coluna', () => {
    const [row] = parseExport([exportRow({ 20: '/a.png | /b.png' })])
    expect(row.images).toEqual(['/a.png', '/b.png'])
  })

  it('destaque ausente não vira destaque', () => {
    const [row] = parseExport([exportRow({ 12: '' })])
    expect(row.featured).toBe(false)
  })

  /*
   * Padrões opostos de propósito: uma coluna `ativo` ausente não pode desligar
   * o catálogo inteiro.
   */
  it('ativo ausente continua ativo', () => {
    const [row] = parseProductsCsv(
      'nome;categoria;preco;estoque\n"Buquê";buques;"10,00";1',
      LABELS,
      MESSAGES,
    )
    expect(row.active).toBe(true)
  })

  it('aponta a linha do ARQUIVO, contando o cabeçalho', () => {
    const rows = parseExport([exportRow(), exportRow({ 1: 'outro' })])
    expect(rows.map((row) => row.line)).toEqual([2, 3])
  })

  it('gera o slug a partir do nome quando a coluna está vazia', () => {
    const [row] = parseExport([exportRow({ 1: '', 4: 'Cartão Mãe & Filha' })])
    expect(row.slug).toBe('cartao-mae-filha')
  })
})

describe('cents', () => {
  it('lê o formato pt-BR com milhar', () => {
    expect(cents('1.234,56')).toBe(123456)
  })

  it('lê o formato com ponto decimal', () => {
    expect(cents('1234.56')).toBe(123456)
  })

  it('vazio é zero', () => {
    expect(cents('')).toBe(0)
  })
})
