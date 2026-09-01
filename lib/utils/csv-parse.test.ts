import { describe, expect, it } from 'vitest'
import { csvFile } from './csv'
import { normalizeHeader, parseCsv } from './csv-parse'

describe('parseCsv', () => {
  it('separa células e linhas', () => {
    expect(parseCsv('a;b\n1;2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ])
  })

  /*
   * O defeito que motivou este módulo. `csvCell` cita TODO campo, então vazio
   * sai como `""` — e o parser anterior lia isso como aspa escapada em
   * qualquer posição, devolvendo `"`. Na tela de importação, NCM/CEST/Origem/
   * CFOP em branco chegavam à validação como `"` e eram rejeitados.
   */
  it('lê campo citado vazio como string vazia, não como aspa', () => {
    expect(parseCsv('"a";"";"c"')).toEqual([['a', '', 'c']])
  })

  it('desescapa aspa dentro do campo citado', () => {
    expect(parseCsv('"diz ""oi"" aqui";b')).toEqual([['diz "oi" aqui', 'b']])
  })

  it('preserva o separador dentro das aspas', () => {
    expect(parseCsv('"Rosa; branca";2')).toEqual([['Rosa; branca', '2']])
  })

  /*
   * Descrição de produto com quebra de linha é campo válido. Dividir o texto
   * em linhas ANTES de olhar as aspas — o que a versão anterior fazia —
   * transformava um produto em duas linhas quebradas.
   */
  it('aceita quebra de linha dentro do campo citado', () => {
    // O separador é detectado no CABEÇALHO, que nunca tem quebra de linha —
    // por isso o exemplo começa por ele, como um arquivo de verdade.
    expect(parseCsv('nome;descricao\n"Rosa";"linha 1\nlinha 2"')).toEqual([
      ['nome', 'descricao'],
      ['Rosa', 'linha 1\nlinha 2'],
    ])
  })

  it('aceita CRLF', () => {
    expect(parseCsv('a;b\r\n1;2\r\n')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ])
  })

  it('descarta a linha vazia do fim do arquivo', () => {
    expect(parseCsv('a;b\n1;2\n\n')).toHaveLength(2)
  })

  it('detecta vírgula quando não há ponto e vírgula', () => {
    expect(parseCsv('a,b\n1,2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ])
  })

  /*
   * O contrato que importa: o que a exportação escreve, a importação lê de
   * volta igual. Era exatamente isto que estava quebrado.
   */
  it('faz o round-trip do que `csvFile` escreve', () => {
    const linhas = [
      ['Rosa "Vermelha"', '', 'a; b', 'quebra\nde linha'],
      ['', '', '', ''],
    ]
    const [, ...corpo] = parseCsv(csvFile(['a', 'b', 'c', 'd'], linhas))

    // A segunda linha do exemplo é toda vazia — e linha vazia é descartada.
    expect(corpo).toEqual([linhas[0]])
  })
})

describe('normalizeHeader', () => {
  it('iguala o rótulo humano à chave técnica', () => {
    expect(normalizeHeader('Código de barras')).toBe('codigo_de_barras')
    expect(normalizeHeader('Preço')).toBe('preco')
    expect(normalizeHeader('  Descrição curta ')).toBe('descricao_curta')
  })

  it('deixa a chave técnica intacta', () => {
    expect(normalizeHeader('descricao_curta')).toBe('descricao_curta')
  })
})
