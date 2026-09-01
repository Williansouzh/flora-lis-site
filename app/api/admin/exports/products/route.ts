import { productRepository } from '@/lib/repositories'
import { withAdminSession } from '@/lib/api/route-helpers'
import { csvFile, csvResponse } from '@/lib/utils/csv'

/**
 * Exportação de produtos em CSV.
 *
 * A coluna `Categoria` traz o IDENTIFICADOR (`cartoes`), e não o rótulo
 * traduzido. Traduzir aqui fazia o arquivo mudar de conteúdo conforme o idioma
 * de quem clicou em exportar — um catálogo exportado com o painel em inglês
 * saía com `Cards`, e a importação (que compara com o identificador) recusava
 * todas as linhas com "Categoria inválida". Exportação é dado, não tela: o que
 * sai daqui precisa voltar por `parseProductsCsv` sem tradutor no meio.
 */
export const GET = withAdminSession(async () => {
  const products = []
  let page = 1
  let pages = 1
  do {
    const batch = await productRepository.findAllForAdminPaginated({ page, limit: 100 })
    products.push(...batch.products)
    pages = batch.pages
    page += 1
  } while (page <= pages)
  const content = csvFile(
    ['ID', 'Slug', 'SKU', 'Código de barras', 'Nome', 'Categoria', 'Preço', 'Promocional', 'Custo', 'Estoque', 'Estoque baixo', 'Ativo', 'Destaque', 'NCM', 'CEST', 'Origem', 'CFOP', 'CSOSN', 'CST', 'Unidade', 'Imagens', 'Variações', 'Descrição curta', 'Descrição'],
    products.map((p) => [
      p.id, p.slug, p.sku, p.barcode, p.name, p.category,
      (p.price / 100).toFixed(2).replace('.', ','),
      p.discountPrice == null ? '' : (p.discountPrice / 100).toFixed(2).replace('.', ','),
      p.cost == null ? '' : (p.cost / 100).toFixed(2).replace('.', ','),
      p.stock, p.lowStockThreshold ?? 3, p.isActive ? 'Sim' : 'Não',
      p.isFeatured ? 'Sim' : 'Não', p.ncm, p.cest, p.origem, p.cfop,
      p.csosn, p.cst, p.unidade, p.images.join(' | '),
      (p.variants ?? []).map((v) => `${v.label}:${(v.price / 100).toFixed(2)}`).join(' | '),
      p.shortDescription, p.description,
    ]),
  )
  return csvResponse(`produtos-${new Date().toISOString().slice(0, 10)}.csv`, content)
})
