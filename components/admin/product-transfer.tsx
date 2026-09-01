'use client'

import { useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Download, FileSpreadsheet, LoaderCircle, Upload, X } from 'lucide-react'
import { adminFetch } from '@/lib/api/admin-fetch'
import { parseProductsCsv, type CategoryAliases, type ImportMessages, type ImportRow } from '@/lib/products/import-csv'
import type { Product } from '@/types/product'

export function ProductTransfer({ onImported, categoryAliases }: { onImported: () => void; categoryAliases: CategoryAliases }) {
  const tm = useTranslations('admin.transfer')
  const input = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [rows, setRows] = useState<ImportRow[]>([])
  const [running, setRunning] = useState(false)
  const [result, setResult] = useState<string | null>(null)
  const messages: ImportMessages = {
    name: tm('errors.name'),
    category: (value, options) => tm('errors.category', { value, options }),
    categoryEmpty: (options) => tm('errors.categoryEmpty', { options }),
    price: (value) => tm('errors.price', { value }),
    priceEmpty: tm('errors.priceEmpty'),
    stock: (value) => tm('errors.stock', { value }),
    ncm: (value) => tm('errors.ncm', { value }),
    cest: (value) => tm('errors.cest', { value }),
    origem: (value) => tm('errors.origem', { value }),
    cfop: (value) => tm('errors.cfop', { value }),
  }

  async function readFile(file?: File) {
    if (!file) return
    setRows(parseProductsCsv(await file.text(), categoryAliases, messages))
    setResult(null)
    setOpen(true)
  }

  async function runImport() {
    if (rows.some((row) => row.errors.length)) return
    setRunning(true)
    let created = 0; let updated = 0; let failed = 0
    const allProducts: Product[] = []
    let catalogPage = 1; let catalogPages = 1
    do {
      const response = await adminFetch(`/api/products?limit=100&page=${catalogPage}`)
      const catalog = await response.json() as { products?: Product[]; pages?: number }
      allProducts.push(...(catalog.products ?? [])); catalogPages = catalog.pages ?? 1; catalogPage += 1
    } while (catalogPage <= catalogPages)
    const bySlug = new Map(allProducts.map((product) => [product.slug, product]))
    for (const row of rows) {
      const existing = bySlug.get(row.slug)
      const payload = { name: row.name, slug: row.slug, sku: row.sku, barcode: row.barcode, category: row.category, categoryIds: existing?.category === row.category ? existing.categoryIds : undefined, price: row.price, discountPrice: row.discountPrice, cost: row.cost, stock: row.stock, lowStockThreshold: row.lowStockThreshold, shortDescription: row.shortDescription, description: row.description, images: row.images.length ? row.images : ['/placeholder.svg'], variants: row.variants, isActive: row.active, isFeatured: row.featured, ncm: row.ncm, cest: row.cest, origem: row.origem, cfop: row.cfop, csosn: row.csosn, cst: row.cst, unidade: row.unidade }
      const response = await adminFetch(existing ? `/api/products/${existing.id}` : '/api/products', { method: existing ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      if (response.ok) existing ? updated++ : created++; else failed++
    }
    setResult(`${created} criado(s), ${updated} atualizado(s), ${failed} com erro.`)
    setRunning(false); onImported()
  }

  const invalidRows = rows.filter((row) => row.errors.length)
  return <>
    <div className="flex flex-wrap gap-2"><a href="/api/admin/exports/products" className="inline-flex min-h-10 items-center gap-2 rounded-md border border-border px-3 text-sm font-semibold hover:bg-creme"><Download className="size-4" />{tm('exportCsv')}</a><button type="button" onClick={() => input.current?.click()} className="inline-flex min-h-10 items-center gap-2 rounded-md border border-border px-3 text-sm font-semibold hover:bg-creme"><Upload className="size-4" />{tm('importCsv')}</button><button type="button" onClick={downloadTemplate} className="inline-flex min-h-10 items-center gap-2 rounded-md px-3 text-sm text-texto-suave hover:bg-creme"><FileSpreadsheet className="size-4" />{tm('template')}</button><input ref={input} hidden type="file" accept=".csv,text/csv" onChange={(event) => void readFile(event.target.files?.[0])} /></div>
    {open && <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/45 p-2 backdrop-blur-[2px]"><div className="my-0 flex max-h-[calc(100dvh-0.5rem)] w-full max-w-5xl flex-col overflow-hidden rounded-lg border border-border bg-card shadow-2xl sm:my-8 sm:max-h-[calc(100dvh-4rem)]"><header className="flex shrink-0 items-start justify-between gap-4 border-b border-border px-4 py-3 sm:px-6 sm:py-4"><div className="min-w-0"><h2 className="text-lg font-semibold text-foreground sm:text-xl">{tm('preview')}</h2><p className="mt-1 text-sm text-muted-foreground">{rows.length} linha(s) encontrada(s). Revise as validações antes de importar.</p></div><button type="button" onClick={() => setOpen(false)} aria-label={tm('close')} className="grid size-10 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"><X className="size-5" /></button></header><div className="min-h-0 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">{invalidRows.length > 0 && <div role="alert" className="mb-4 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-sm text-destructive"><strong>{invalidRows.length} linha(s) precisam de correção.</strong> Veja o campo e o valor recebido na coluna Validação.</div>}{rows.length === 0 && <p className="rounded-md border border-dashed border-border p-8 text-center text-sm text-muted-foreground">Nenhuma linha de produto encontrada neste arquivo.</p>}{rows.length > 0 && <div className="overflow-x-auto rounded-md border border-border"><table className="w-full min-w-[720px] text-sm"><thead className="bg-muted/60 text-left text-xs uppercase tracking-wide text-muted-foreground"><tr><th className="p-3">{tm('columns.row')}</th><th className="p-3">{tm('columns.product')}</th><th className="p-3">{tm('columns.category')}</th><th className="p-3">{tm('columns.price')}</th><th className="p-3">{tm('columns.stock')}</th><th className="p-3">{tm('columns.validation')}</th></tr></thead><tbody className="divide-y divide-border">{rows.map((row) => <tr key={row.line} className={row.errors.length ? 'bg-destructive/[0.03]' : undefined}><td className="p-3 align-top tabular-nums text-muted-foreground">{row.line}</td><td className="max-w-56 p-3 align-top"><strong className="block truncate">{row.name || '—'}</strong><span className="block truncate text-xs text-muted-foreground">{row.slug}</span></td><td className="p-3 align-top">{row.categoryRaw || '—'}</td><td className="p-3 align-top tabular-nums">{row.price ? `R$ ${(row.price / 100).toFixed(2).replace('.', ',')}` : '—'}</td><td className="p-3 align-top tabular-nums">{row.stock}</td><td className="min-w-72 p-3 align-top">{row.errors.length ? <ul className="space-y-1 text-xs text-destructive">{row.errors.map((error) => <li key={error}>• {error}</li>)}</ul> : <span className="text-xs font-medium text-musgo">Pronto para importar</span>}</td></tr>)}</tbody></table></div>}{result && <p role="status" className="mt-4 rounded-md bg-muted p-3 text-sm font-semibold">{result}</p>}</div><footer className="flex shrink-0 flex-col-reverse gap-2 border-t border-border bg-muted/30 px-4 py-3 sm:flex-row sm:justify-end sm:px-6"><button type="button" onClick={() => setOpen(false)} className="min-h-10 rounded-md px-4 text-sm font-semibold text-muted-foreground hover:bg-muted">{tm('cancel')}</button><button type="button" onClick={() => void runImport()} disabled={!rows.length || invalidRows.length > 0 || running} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-md bg-vinho px-5 text-sm font-semibold text-primary-foreground disabled:opacity-40">{running && <LoaderCircle className="size-4 animate-spin" />}Importar {rows.length} produto(s)</button></footer></div></div>}
  </>
}

function downloadTemplate() {
  const csv = '\uFEFFnome;slug;sku;codigo_barras;categoria;preco;custo;estoque;ativo;imagem;descricao_curta;descricao;ncm;cest;origem;cfop;csosn;cst;unidade\n"Buquê Exemplo";buque-exemplo;BUQ-001;7891234567895;buques;149,90;70,00;10;Sim;/placeholder.svg;"Descrição curta do produto";"Descrição completa do produto";06031100;;0;5102;102;;UN\n'
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'modelo-importacao-produtos.csv'; anchor.click(); URL.revokeObjectURL(url)
}
