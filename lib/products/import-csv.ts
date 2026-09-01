import { normalizeHeader, parseCsv } from '@/lib/utils/csv-parse'
import { PRODUCT_CATEGORIES, type ProductCategory } from '@/types/product'
import type { ProductVariant } from '@/types/product'

/**
 * Lê o CSV de produtos — inclusive o que a própria exportação gera.
 *
 * Módulo PURO, fora do componente, porque o defeito que ele conserta é de
 * leitura de dados e não de interface: importar o arquivo exportado por outra
 * loja acusava "Categoria inválida · Preço inválido · NCM inválido · CEST
 * inválido · Origem inválida · CFOP inválido" em toda linha, e nada disso
 * aparecia num teste de componente.
 *
 * Eram três causas empilhadas:
 *
 * 1. Campo citado vazio (`""`) virava o caractere `"` — ver `parseCsv`. É de
 *    onde vinham os quatro erros fiscais, em colunas que estavam EM BRANCO.
 * 2. A exportação escreve o rótulo humano no cabeçalho (`Preço`, `Descrição
 *    curta`, `Código de barras`) e a importação procurava a chave técnica
 *    (`preco`, `descricao_curta`). Coluna não encontrada devolvia vazio; preço
 *    vazio virava zero, e zero é "Preço inválido". As descrições, o código de
 *    barras e as imagens sumiam calados.
 * 3. A exportação escrevia a categoria TRADUZIDA (`Cards`, num painel em
 *    inglês) e a importação esperava o identificador (`cartoes`).
 *
 * A (3) foi resolvida na origem: a exportação passa a escrever o identificador,
 * que é o dado. Aqui aceitamos os dois — identificador e rótulo do idioma
 * atual — para que os arquivos já exportados continuem entrando.
 */

/**
 * Rótulo normalizado → identificador, para aceitar o CSV já exportado.
 *
 * Vem do servidor com os rótulos dos TRÊS idiomas — ver
 * `productCategoryAliases`. Um catálogo exportado com o painel em inglês traz
 * `Cards` na coluna, e o painel em português não teria como reconhecer isso
 * com o catálogo do próprio idioma.
 */
export type CategoryAliases = Record<string, ProductCategory | string>

export interface ImportRow {
  /** Linha no ARQUIVO (1 é o cabeçalho), para o lojista achar na planilha. */
  line: number
  name: string
  slug: string
  sku: string
  barcode: string
  category: ProductCategory
  /** O que estava escrito na coluna, para a mensagem de erro poder citar. */
  categoryRaw: string
  price: number
  discountPrice: number | null
  cost: number | null
  stock: number
  lowStockThreshold: number
  active: boolean
  featured: boolean
  shortDescription: string
  description: string
  images: string[]
  variants: ProductVariant[]
  ncm: string
  cest: string
  origem: string
  cfop: string
  csosn: string
  cst: string
  unidade: string
  errors: string[]
}

/**
 * Textos de erro, injetados pelo chamador.
 *
 * A tela resolve do catálogo (`admin.transfer.errors.*`) e passa para cá. Antes
 * as frases eram literais em português dentro do componente — invisíveis para
 * o gate de i18n porque não passavam por `useTranslations`.
 */
export interface ImportMessages {
  name: string | ((value: string) => string)
  /**
   * Cada mensagem recebe o que estava ESCRITO na célula.
   *
   * "Categoria inválida" não diz o que fazer: o lojista olha a planilha, vê
   * uma categoria preenchida e não tem como saber que o problema é o idioma em
   * que ela foi escrita. "Categoria inválida: “Cards”. Use uma destas:
   * romance, buques…" resolve sozinha.
   */
  category: string | ((value: string, options: string) => string)
  categoryEmpty?: string | ((options: string) => string)
  price: string | ((value: string) => string)
  priceEmpty?: string
  stock: string | ((value: string) => string)
  ncm: string | ((value: string) => string)
  cest: string | ((value: string) => string)
  origem: string | ((value: string) => string)
  cfop: string | ((value: string) => string)
}

function resolveMessage(message: string | ((value: string) => string), value: string): string {
  return typeof message === 'function' ? message(value) : message
}

/**
 * Nome técnico de cada coluna → como ela pode aparecer no arquivo.
 *
 * O cabeçalho passa por `normalizeHeader` antes da busca, então `Preço` e
 * `preco` já são a mesma coisa; esta tabela cobre o que sobra — o rótulo com
 * mais de uma palavra (`codigo_de_barras`) e o plural da exportação
 * (`imagens`) contra o singular do modelo (`imagem`).
 */
const COLUMN_ALIASES: Record<string, readonly string[]> = {
  nome: ['nome', 'name'],
  slug: ['slug'],
  sku: ['sku'],
  codigo_barras: ['codigo_barras', 'codigo_de_barras', 'barcode', 'ean'],
  categoria: ['categoria', 'category'],
  preco: ['preco', 'price'],
  promocional: ['promocional', 'preco_promocional', 'discount_price'],
  custo: ['custo', 'cost'],
  estoque: ['estoque', 'stock'],
  estoque_baixo: ['estoque_baixo', 'limite_estoque', 'low_stock_threshold'],
  ativo: ['ativo', 'active'],
  destaque: ['destaque', 'featured'],
  imagem: ['imagem', 'imagens', 'images'],
  variacoes: ['variacoes', 'variants'],
  descricao_curta: ['descricao_curta', 'resumo', 'short_description'],
  descricao: ['descricao', 'description'],
  ncm: ['ncm'],
  cest: ['cest'],
  origem: ['origem'],
  cfop: ['cfop'],
  csosn: ['csosn'],
  cst: ['cst'],
  unidade: ['unidade', 'unit'],
}

// Compatibilidade com arquivos exportados em inglês/espanhol. Esses aliases
// são dados do domínio (as categorias persistidas são fixas), portanto não
// dependem de uma tradução carregada na sessão do administrador.
const BUILTIN_CATEGORY_ALIASES: Record<string, ProductCategory> = {
  romance: 'romance',
  romance_flowers: 'romance',
  bouquets: 'buques',
  bouquet: 'buques',
  buques: 'buques',
  eventos: 'eventos',
  events: 'eventos',
  presentes: 'presentes',
  gifts: 'presentes',
  cartoes: 'cartoes',
  cards: 'cartoes',
}

/** `1.234,56` e `1234.56` são o mesmo número; devolve centavos. */
export function cents(value: string): number {
  const clean = value.trim()
  if (!clean) return 0
  // Vírgula presente = formato pt-BR, e o ponto é separador de milhar.
  const normalized = clean.includes(',')
    ? clean.replace(/\./g, '').replace(',', '.')
    : clean
  return Math.round(Number(normalized) * 100) || 0
}

export function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

/** `Pequeno:49.90 | Grande:79.90` — o formato que a exportação escreve. */
function parseVariants(raw: string): ProductVariant[] {
  if (!raw.trim()) return []
  return raw
    .split('|')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const separator = part.lastIndexOf(':')
      const label = separator === -1 ? part : part.slice(0, separator).trim()
      const price = separator === -1 ? '' : part.slice(separator + 1)
      return { label, price: cents(price) }
    })
    .filter((variant) => variant.label !== '' && variant.price > 0)
}

const NO = new Set(['não', 'nao', 'no', 'false', '0'])

/**
 * Coluna de sim/não, com padrão explícito para a célula VAZIA.
 *
 * Os dois lados precisam de padrões opostos: coluna `ativo` ausente significa
 * ativo (o modelo de importação não obriga a preencher, e um catálogo inteiro
 * entrando desativado seria pior que o contrário), enquanto `destaque` ausente
 * significa não destacado — destaque é escolha deliberada da vitrine.
 */
const flag = (raw: string, whenEmpty: boolean) =>
  raw.trim() === '' ? whenEmpty : !NO.has(raw.trim().toLowerCase())

export function parseProductsCsv(
  text: string,
  categoryAliases: CategoryAliases,
  messages: ImportMessages,
): ImportRow[] {
  const rows = parseCsv(text)
  if (rows.length < 2) return []

  const headers = rows[0].map(normalizeHeader)
  const indexOf = (column: string) => {
    for (const alias of COLUMN_ALIASES[column] ?? [column]) {
      const found = headers.indexOf(alias)
      if (found !== -1) return found
    }
    return -1
  }
  // Resolvido UMA vez, e não a cada célula: o cabeçalho não muda entre linhas.
  const columns = Object.fromEntries(
    Object.keys(COLUMN_ALIASES).map((column) => [column, indexOf(column)]),
  )

  /*
   * Rótulo → identificador, para aceitar o CSV que a exportação gerava com a
   * categoria traduzida. Comparação normalizada porque o rótulo tem acento e
   * maiúscula (`Cartões`) e o identificador não (`cartoes`).
   */
  const byLabel = new Map<string, ProductCategory>()
  for (const [alias, category] of Object.entries(BUILTIN_CATEGORY_ALIASES)) {
    byLabel.set(normalizeHeader(alias), category)
  }
  for (const [alias, value] of Object.entries(categoryAliases)) {
    // O catálogo do servidor é `rótulo normalizado -> id`; mantemos também
    // compatibilidade com catálogos antigos/testes no formato inverso
    // `id -> rótulo`.
    if (PRODUCT_CATEGORIES.includes(value as ProductCategory)) {
      byLabel.set(normalizeHeader(alias), value as ProductCategory)
    } else if (PRODUCT_CATEGORIES.includes(alias as ProductCategory)) {
      byLabel.set(normalizeHeader(value), alias as ProductCategory)
    }
  }
  // O identificador sempre vale, mesmo sem tabela de rótulos — é o que a
  // exportação escreve hoje e o que o modelo de importação documenta.
  for (const category of PRODUCT_CATEGORIES) {
    byLabel.set(normalizeHeader(category), category)
  }
  const categoryOptions = PRODUCT_CATEGORIES.join(', ')

  return rows.slice(1).map((cells, index) => {
    const get = (column: string) => cells[columns[column]]?.trim() ?? ''

    const name = get('nome')
    const categoryRaw = get('categoria')
    const category = byLabel.get(normalizeHeader(categoryRaw))
    const priceRaw = get('preco')
    const price = cents(priceRaw)
    const stockRaw = get('estoque')
    const stock = Number(stockRaw || 0)
    const costRaw = get('custo')
    const discountRaw = get('promocional')
    const lowStockRaw = get('estoque_baixo')
    const shortDescription =
      get('descricao_curta') || `${name} disponível no catálogo da floricultura.`
    const description = get('descricao') || shortDescription

    const fiscal = {
      ncm: get('ncm'),
      cest: get('cest'),
      origem: get('origem'),
      cfop: get('cfop'),
      csosn: get('csosn'),
      cst: get('cst'),
    }

    const errors: string[] = []
    if (name.length < 2) errors.push(resolveMessage(messages.name, name))
    if (!category) {
      if (categoryRaw) {
        errors.push(
          typeof messages.category === 'function'
            ? messages.category(categoryRaw, categoryOptions)
            : messages.category,
        )
      } else if (typeof messages.categoryEmpty === 'function') {
        errors.push(messages.categoryEmpty(categoryOptions))
      } else if (messages.categoryEmpty) {
        errors.push(messages.categoryEmpty)
      } else {
        errors.push(
          typeof messages.category === 'function'
            ? messages.category('', categoryOptions)
            : messages.category,
        )
      }
    }
    if (price < 1) errors.push(priceRaw ? resolveMessage(messages.price, priceRaw) : messages.priceEmpty ?? resolveMessage(messages.price, priceRaw))
    if (!Number.isInteger(stock) || stock < 0) errors.push(resolveMessage(messages.stock, stockRaw))
    if (fiscal.ncm && !/^\d{8}$/.test(fiscal.ncm)) errors.push(resolveMessage(messages.ncm, fiscal.ncm))
    if (fiscal.cest && !/^\d{7}$/.test(fiscal.cest)) errors.push(resolveMessage(messages.cest, fiscal.cest))
    if (fiscal.origem && !/^[0-8]$/.test(fiscal.origem)) errors.push(resolveMessage(messages.origem, fiscal.origem))
    if (fiscal.cfop && !/^\d{4}$/.test(fiscal.cfop)) errors.push(resolveMessage(messages.cfop, fiscal.cfop))

    return {
      line: index + 2,
      name,
      slug: get('slug') || slugify(name),
      sku: get('sku').toUpperCase(),
      barcode: get('codigo_barras'),
      // A linha inválida ainda precisa de um valor tipado para a pré-visualização
      // renderizar; a importação está bloqueada enquanto houver erro.
      category: category ?? PRODUCT_CATEGORIES[0],
      categoryRaw,
      price,
      discountPrice: discountRaw ? cents(discountRaw) : null,
      cost: costRaw ? cents(costRaw) : null,
      stock,
      lowStockThreshold: lowStockRaw ? Number(lowStockRaw) : 3,
      active: flag(get('ativo'), true),
      featured: flag(get('destaque'), false),
      shortDescription,
      description,
      images: get('imagem')
        .split('|')
        .map((url) => url.trim())
        .filter(Boolean),
      variants: parseVariants(get('variacoes')),
      ...fiscal,
      unidade: get('unidade') || 'UN',
      errors,
    }
  })
}
