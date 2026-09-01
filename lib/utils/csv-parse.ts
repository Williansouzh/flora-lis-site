/**
 * Leitura de CSV — o outro lado de `csvFile`.
 *
 * Existe porque a versão anterior morava dentro da tela de importação e
 * quebrava no arquivo que a própria exportação gera. `csvCell` cita TODO
 * campo, então um campo vazio sai como `""` — e o parser antigo lia `""` como
 * "aspa escapada" em qualquer posição, devolvendo um caractere `"` no lugar de
 * string vazia. O efeito aparecia longe da causa: NCM, CEST, Origem e CFOP em
 * branco na planilha chegavam à validação como `"` e eram rejeitados como
 * inválidos.
 *
 * A regra do RFC 4180 que resolve isso é posicional: `""` só é aspa escapada
 * DENTRO de um campo citado. Fora, a primeira aspa abre o campo e a segunda o
 * fecha — o campo é vazio.
 *
 * O parser também não pode dividir o texto em linhas antes de olhar as aspas:
 * uma descrição de produto com quebra de linha é um campo válido e legal, e
 * `split('\n')` a transformaria em duas linhas quebradas.
 */

/** Descobre o separador pela primeira linha FÍSICA — antes de citar nada. */
function detectDelimiter(text: string): string {
  const firstLine = text.slice(0, text.search(/\r?\n/) + 1 || undefined)
  return firstLine.split(';').length > firstLine.split(',').length ? ';' : ','
}

/**
 * Devolve as linhas do CSV como listas de células, já sem aspas.
 *
 * Linhas totalmente vazias são descartadas: editores de planilha costumam
 * deixar uma no fim do arquivo, e ela viraria um produto sem nome.
 */
export function parseCsv(text: string, delimiter?: string): string[][] {
  const source = text.replace(/^\uFEFF/, '')
  const separator = delimiter ?? detectDelimiter(source)

  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false

  const endField = () => {
    row.push(field)
    field = ''
  }
  const endRow = () => {
    endField()
    if (row.some((cell) => cell !== '')) rows.push(row)
    row = []
  }

  for (let index = 0; index < source.length; index++) {
    const char = source[index]

    if (quoted) {
      if (char !== '"') {
        field += char
        continue
      }
      // Dentro do campo citado, `""` é uma aspa literal; uma aspa só fecha.
      if (source[index + 1] === '"') {
        field += '"'
        index++
      } else {
        quoted = false
      }
      continue
    }

    if (char === '"') {
      quoted = true
    } else if (char === separator) {
      endField()
    } else if (char === '\r') {
      // CRLF: o `\n` seguinte é que termina a linha.
      if (source[index + 1] === '\n') continue
      endRow()
    } else if (char === '\n') {
      endRow()
    } else {
      field += char
    }
  }

  // Última linha sem quebra no fim do arquivo.
  if (field !== '' || row.length) endRow()

  return rows
}

/**
 * Normaliza o nome de uma coluna para comparação.
 *
 * `"Código de barras"` e `codigo_barras` são a MESMA coluna: a exportação
 * escreve o rótulo humano, com acento e espaço, e o modelo de importação
 * escreve a chave técnica. Sem isto, importar o arquivo que o painel acabou de
 * exportar perde preço, descrições e imagens — as colunas simplesmente não são
 * encontradas, e um preço não encontrado vira zero, que é "Preço inválido".
 */
export function normalizeHeader(header: string): string {
  return header
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
}
