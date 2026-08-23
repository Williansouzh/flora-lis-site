'use client'

import { useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Download, FileSpreadsheet, LoaderCircle, Upload, X } from 'lucide-react'
import { adminFetch } from '@/lib/api/admin-fetch'
import type { Product, ProductCategory } from '@/types/product'

type ImportRow = {
  line: number
  name: string
  sku: string
  barcode: string
  slug: string
  category: ProductCategory
  price: number
  cost: number | null
  stock: number
  active: boolean
  shortDescription: string
  description: string
  image: string
  ncm: string
  cest: string
  origem: string
  cfop: string
  csosn: string
  cst: string
  unidade: string
  errors: string[]
}

const VALID_CATEGORIES = new Set(['romance', 'buques', 'eventos', 'presentes', 'cartoes'])

export function ProductTransfer({ onImported }: { onImported: () => void }) {
  const tm = useTranslations('admin.transfer')
  const input = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [rows, setRows] = useState<ImportRow[]>([])
  const [running, setRunning] = useState(false)
  const [result, setResult] = useState<string | null>(null)

  async function readFile(file?: File) {
    if (!file) return
    const text = await file.text()
    setRows(parseProducts(text))
    setResult(null)
    setOpen(true)
  }

  async function runImport() {
    if (rows.some((r) => r.errors.length)) return
    setRunning(true)
    let created = 0
    let updated = 0
    let failed = 0
    const allProducts: Product[] = []
    let catalogPage = 1
    let catalogPages = 1
    do {
      const catalogResponse = await adminFetch(`/api/products?limit=100&page=${catalogPage}`)
      const catalog = await catalogResponse.json() as { products?: Product[]; pages?: number }
      allProducts.push(...(catalog.products ?? []))
      catalogPages = catalog.pages ?? 1
      catalogPage += 1
    } while (catalogPage <= catalogPages)
    const bySlug = new Map(allProducts.map((p) => [p.slug, p]))
    for (const row of rows) {
      const existing = bySlug.get(row.slug)
      const payload = {
        name: row.name, slug: row.slug, sku: row.sku, barcode: row.barcode, category: row.category,
        categoryIds: existing?.category === row.category ? existing.categoryIds : undefined,
        price: row.price, cost: row.cost, stock: row.stock,
        shortDescription: row.shortDescription, description: row.description,
        images: [row.image || '/placeholder.svg'],
        lowStockThreshold: 3, isActive: row.active, isFeatured: false,
        discountPrice: null, variants: [],
        ncm: row.ncm, cest: row.cest, origem: row.origem, cfop: row.cfop,
        csosn: row.csosn, cst: row.cst, unidade: row.unidade,
      }
      const response = await adminFetch(existing ? `/api/products/${existing.id}` : '/api/products', {
        method: existing ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (response.ok) existing ? updated++ : created++
      else failed++
    }
    setResult(`${created} criado(s), ${updated} atualizado(s), ${failed} com erro.`)
    setRunning(false)
    onImported()
  }

  return <>
    <div className="flex flex-wrap gap-2">
      <a href="/api/admin/exports/products" className="inline-flex min-h-10 items-center gap-2 rounded-md border border-border px-3 text-sm font-semibold hover:bg-creme"><Download className="size-4" />{tm('exportCsv')}</a>
      <button type="button" onClick={() => input.current?.click()} className="inline-flex min-h-10 items-center gap-2 rounded-md border border-border px-3 text-sm font-semibold hover:bg-creme"><Upload className="size-4" />{tm('importCsv')}</button>
      <button type="button" onClick={downloadTemplate} className="inline-flex min-h-10 items-center gap-2 rounded-md px-3 text-sm text-texto-suave hover:bg-creme"><FileSpreadsheet className="size-4" />{tm('template')}</button>
      <input ref={input} hidden type="file" accept=".csv,text/csv" onChange={(e) => void readFile(e.target.files?.[0])} />
    </div>
    {open && <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"><div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-xl bg-background p-5 shadow-2xl"><div className="flex items-start justify-between"><div><h2 className="font-heading text-2xl text-bordo">{tm('preview')}</h2><p className="text-sm text-texto-suave">{rows.length} linha(s). Produtos com o mesmo slug serão atualizados.</p></div><button onClick={() => setOpen(false)} aria-label={tm('close')} className="grid size-10 place-items-center rounded-full hover:bg-creme"><X className="size-5" /></button></div>
      <div className="mt-4 overflow-x-auto rounded-lg border border-border"><table className="w-full min-w-[700px] text-sm"><thead className="bg-creme/60 text-left"><tr><th className="p-3">{tm('columns.row')}</th><th className="p-3">{tm('columns.product')}</th><th className="p-3">{tm('columns.category')}</th><th className="p-3">{tm('columns.price')}</th><th className="p-3">{tm('columns.stock')}</th><th className="p-3">{tm('columns.validation')}</th></tr></thead><tbody className="divide-y divide-border">{rows.map((row) => <tr key={row.line}><td className="p-3">{row.line}</td><td className="p-3"><strong>{row.name || '—'}</strong><br/><span className="text-xs text-texto-suave">{row.slug}</span></td><td className="p-3">{row.category}</td><td className="p-3">R$ {(row.price / 100).toFixed(2)}</td><td className="p-3">{row.stock}</td><td className={`p-3 text-xs ${row.errors.length ? 'text-destructive' : 'text-musgo'}`}>{row.errors.join(' · ') || 'Pronto'}</td></tr>)}</tbody></table></div>
      {result && <p className="mt-4 rounded-lg bg-creme p-3 text-sm font-semibold">{result}</p>}
      <div className="mt-5 flex justify-end gap-2"><button onClick={() => setOpen(false)} className="min-h-11 rounded-md px-4 text-sm font-semibold">{tm('cancel')}</button><button onClick={() => void runImport()} disabled={!rows.length || rows.some((r) => r.errors.length) || running} className="inline-flex min-h-11 items-center gap-2 rounded-md bg-vinho px-5 text-sm font-semibold text-primary-foreground disabled:opacity-40">{running && <LoaderCircle className="size-4 animate-spin" />} Importar {rows.length} produto(s)</button></div>
    </div></div>}
  </>
}

function parseProducts(text: string): ImportRow[] {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean)
  if (lines.length < 2) return []
  const delimiter = lines[0].includes(';') ? ';' : ','
  const headers = parseLine(lines[0], delimiter).map((h) => h.trim().toLowerCase())
  const get = (cells: string[], key: string) => cells[headers.indexOf(key)]?.trim() ?? ''
  return lines.slice(1).map((line, index) => {
    const cells = parseLine(line, delimiter)
    const name = get(cells, 'nome')
    const slug = get(cells, 'slug') || slugify(name)
    const category = get(cells, 'categoria') as ProductCategory
    const price = cents(get(cells, 'preco'))
    const costRaw = get(cells, 'custo')
    const stock = Number(get(cells, 'estoque'))
    const shortDescription = get(cells, 'descricao_curta') || `${name} disponível no catálogo da floricultura.`
    const description = get(cells, 'descricao') || shortDescription
    const errors: string[] = []
    if (name.length < 2) errors.push('Nome obrigatório')
    if (!VALID_CATEGORIES.has(category)) errors.push('Categoria inválida')
    if (price < 1) errors.push('Preço inválido')
    if (!Number.isInteger(stock) || stock < 0) errors.push('Estoque inválido')
    const fiscalValues = {
      ncm: get(cells, 'ncm'), cest: get(cells, 'cest'), origem: get(cells, 'origem'),
      cfop: get(cells, 'cfop'), csosn: get(cells, 'csosn'), cst: get(cells, 'cst'),
    }
    if (fiscalValues.ncm && !/^\d{8}$/.test(fiscalValues.ncm)) errors.push('NCM inválido')
    if (fiscalValues.cest && !/^\d{7}$/.test(fiscalValues.cest)) errors.push('CEST inválido')
    if (fiscalValues.origem && !/^[0-8]$/.test(fiscalValues.origem)) errors.push('Origem inválida')
    if (fiscalValues.cfop && !/^\d{4}$/.test(fiscalValues.cfop)) errors.push('CFOP inválido')
    return {
      line: index + 2, name, slug,
      sku: get(cells, 'sku').toUpperCase(),
      barcode: get(cells, 'codigo_barras'),
      category, price,
      cost: costRaw ? cents(costRaw) : null, stock,
      active: !['não', 'nao', 'false', '0'].includes(get(cells, 'ativo').toLowerCase()),
      shortDescription, description, image: get(cells, 'imagem'),
      ...fiscalValues,
      unidade: get(cells, 'unidade') || 'UN', errors,
    }
  })
}

function parseLine(line: string, delimiter: string) {
  const cells: string[] = []; let current = ''; let quoted = false
  for (let i = 0; i < line.length; i++) {
    const char = line[i]
    if (char === '"' && line[i + 1] === '"') { current += '"'; i++ }
    else if (char === '"') quoted = !quoted
    else if (char === delimiter && !quoted) { cells.push(current); current = '' }
    else current += char
  }
  cells.push(current); return cells
}
const cents = (value: string) => Math.round(Number(value.replace(/\./g, '').replace(',', '.')) * 100) || 0
const slugify = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
function downloadTemplate() {
  const csv = '\uFEFFnome;slug;sku;codigo_barras;categoria;preco;custo;estoque;ativo;imagem;descricao_curta;descricao;ncm;cest;origem;cfop;csosn;cst;unidade\n"Buquê Exemplo";buque-exemplo;BUQ-001;7891234567895;buques;149,90;70,00;10;Sim;/placeholder.svg;"Descrição curta do produto";"Descrição completa do produto";06031100;;0;5102;102;;UN\n'
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a'); a.href = url; a.download = 'modelo-importacao-produtos.csv'; a.click(); URL.revokeObjectURL(url)
}
