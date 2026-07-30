'use client'

import { useEffect, useState } from 'react'
import useSWR from 'swr'
import { Boxes, CalendarClock, ImageOff, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { SmartImage } from '@/components/ui/smart-image'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Modal } from '@/components/ui/modal'
import { ProductForm } from '@/components/admin/product-form'
import { ProductTransfer } from '@/components/admin/product-transfer'
import { StockManager } from '@/components/admin/stock-manager'
import { AdminPagination } from '@/components/admin/admin-pagination'
import { adminFetch } from '@/lib/api/admin-fetch'
import { formatCurrency, plural } from '@/lib/utils/format'
import { CATEGORY_LABELS, type Product } from '@/types/product'
import type { PaginatedProductsResult } from '@/lib/repositories/product.repository.api'
import type { ProductFormValues } from '@/lib/validations/product'

const fetcher = (url: string) => adminFetch(url).then((r) => r.json())

const DEFAULT_LOW_STOCK = 3
const isLowStock = (p: Product) =>
  p.stock <= (p.lowStockThreshold ?? DEFAULT_LOW_STOCK)

/** Margem percentual sobre o preço efetivo; null quando não há custo. */
const marginPct = (p: Product): number | null => {
  if (p.cost == null) return null
  const price = p.discountPrice ?? p.price
  if (price <= 0) return null
  return Math.round(((price - p.cost) / price) * 100)
}

/**
 * Faixa de saúde da margem.
 *
 * A cor é REDUNDANTE: o número já está escrito ao lado, então quem não
 * distingue os tons não perde informação — a cor só acelera a varredura de uma
 * lista longa. O `title` explica a faixa para quem passar o mouse.
 *
 * Os cortes (30% e 50%) são referência de varejo de flores, onde a perda por
 * perecibilidade come a margem nominal. Viraram constantes nomeadas para ficar
 * óbvio onde ajustar quando a loja tiver número próprio.
 */
const MARGIN_LOW = 30
const MARGIN_HEALTHY = 50

function marginBand(m: number): { className: string; hint: string } {
  if (m < 0) {
    return {
      className: 'text-destructive font-medium',
      hint: 'Prejuízo: o preço está abaixo do custo.',
    }
  }
  if (m < MARGIN_LOW) {
    return {
      className: 'text-vinho',
      hint: `Margem baixa (abaixo de ${MARGIN_LOW}%).`,
    }
  }
  if (m < MARGIN_HEALTHY) {
    return {
      className: 'text-[color-mix(in_srgb,var(--dourado)_60%,black)]',
      hint: `Margem média (${MARGIN_LOW}–${MARGIN_HEALTHY}%).`,
    }
  }
  return {
    className: 'text-musgo font-medium',
    hint: `Margem saudável (${MARGIN_HEALTHY}% ou mais).`,
  }
}

interface ExpiringLot {
  id: string
  productName: string
  quantity: number
  expiresAt: string | null
}

const PAGE_SIZE = 20

export function ProductsManager({
  initial,
  maxImages,
}: {
  initial: PaginatedProductsResult
  /** Teto de fotos por produto do plano da loja. */
  maxImages: number
}) {
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search)
      setPage(1)
    }, 300)
    return () => clearTimeout(t)
  }, [search])

  const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) })
  if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim())

  const { data, mutate } = useSWR<PaginatedProductsResult>(
    `/api/products?${params.toString()}`,
    fetcher,
    { fallbackData: initial, keepPreviousData: true },
  )
  const products = data?.products ?? []
  const total = data?.total ?? 0
  const pages = data?.pages ?? 1

  const { data: expiringData } = useSWR<{ lots: ExpiringLot[] }>(
    '/api/stock/expiring?days=7',
    fetcher,
  )
  const expiringLots = expiringData?.lots ?? []
  const expiringUnits = expiringLots.reduce((sum, l) => sum + l.quantity, 0)

  // Contagem de estoque baixo do catálogo inteiro (não só da página visível).
  const { data: lowStockData, mutate: mutateLowStock } = useSWR<{ count: number }>(
    '/api/stock/low-count',
    fetcher,
  )
  const lowStockCount = lowStockData?.count ?? 0

  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Product | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [stockProduct, setStockProduct] = useState<Product | null>(null)

  function openCreate() {
    setEditing(null)
    setError(null)
    setOpen(true)
  }

  function openEdit(product: Product) {
    setEditing(product)
    setError(null)
    setOpen(true)
  }

  async function handleSubmit(values: ProductFormValues) {
    setSubmitting(true)
    setError(null)
    try {
      const url = editing ? `/api/products/${editing.id}` : '/api/products'
      const method = editing ? 'PUT' : 'POST'
      const res = await adminFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error ?? 'Erro ao salvar produto.')
      }
      if (!editing) setPage(1)
      setOpen(false)
      await Promise.all([mutate(), mutateLowStock()])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro inesperado.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleDelete(product: Product) {
    if (!confirm(`Excluir "${product.name}"?`)) return
    await adminFetch(`/api/products/${product.id}`, { method: 'DELETE' })
    await Promise.all([mutate(), mutateLowStock()])
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-3xl text-bordo">Produtos</h1>
          <p className="text-texto-suave">
            {plural(total, 'produto cadastrado', 'produtos cadastrados')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ProductTransfer onImported={() => void Promise.all([mutate(), mutateLowStock()])} />
          <Button onClick={openCreate}><Plus className="size-4" />Novo produto</Button>
        </div>
      </header>

      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-texto-suave" />
        <Input
          aria-label="Buscar produto"
          placeholder="Buscar por nome…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9"
        />
      </div>

      {lowStockCount > 0 && (
        <div className="flex items-center gap-2 rounded-lg border border-dourado/40 bg-dourado/10 px-4 py-3 text-sm text-bordo">
          <Boxes className="size-4 shrink-0" />
          <span>
            {plural(lowStockCount, 'produto')} com <strong>estoque baixo</strong> — revise a reposição.
          </span>
        </div>
      )}

      {expiringLots.length > 0 && (
        <div className="flex items-center gap-2 rounded-lg border border-vinho/30 bg-vinho/5 px-4 py-3 text-sm text-bordo">
          <CalendarClock className="size-4 shrink-0" />
          <span>
            {plural(expiringUnits, 'unidade')} em {plural(expiringLots.length, 'lote')}{' '}
            <strong>vencem nos próximos 7 dias</strong>
            {' — '}
            {expiringLots
              .slice(0, 3)
              .map((l) => l.productName)
              .join(', ')}
            {expiringLots.length > 3 ? '…' : '.'}
          </span>
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-border bg-background">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-border bg-creme/50 text-texto-suave">
            <tr>
              <th className="px-4 py-3 font-medium">Produto</th>
              <th className="px-4 py-3 font-medium">Categoria</th>
              <th className="px-4 py-3 font-medium">Preço</th>
              <th className="px-4 py-3 font-medium">Margem</th>
              <th className="px-4 py-3 font-medium">Estoque</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {products.map((product) => (
              <tr key={product.id}>
                {/*
                  Miniatura junto do nome: com dezenas de itens de nomes
                  parecidos ("Buquê Aurora" vs "Buquê Aurora Coral"), a foto é
                  o que identifica de relance — e é como o lojista pensa no
                  próprio catálogo.
                */}
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <span className="relative block size-10 shrink-0 overflow-hidden bg-muted">
                      {product.images[0] ? (
                        <SmartImage
                          src={product.images[0]}
                          alt=""
                          fill
                          sizes="40px"
                          className="object-cover"
                        />
                      ) : (
                        <span className="flex h-full items-center justify-center text-texto-suave">
                          <ImageOff className="size-3.5" strokeWidth={1.5} />
                        </span>
                      )}
                    </span>
                    <span className="font-medium text-foreground">
                      {product.name}
                    </span>
                  </div>
                </td>
                <td className="px-4 py-3 text-texto-suave">
                  {CATEGORY_LABELS[product.category]}
                </td>
                <td className="px-4 py-3 text-foreground">
                  {formatCurrency(product.discountPrice ?? product.price)}
                </td>
                <td className="px-4 py-3">
                  {(() => {
                    const m = marginPct(product)
                    if (m === null)
                      return (
                        <span
                          className="text-texto-suave"
                          title="Sem custo cadastrado — informe o custo em Estoque para acompanhar a margem."
                        >
                          —
                        </span>
                      )
                    const band = marginBand(m)
                    return (
                      <span className={band.className} title={band.hint}>
                        {m}%
                      </span>
                    )
                  })()}
                </td>
                <td className="px-4 py-3 text-foreground">
                  <span className="inline-flex items-center gap-2">
                    {product.stock}
                    {isLowStock(product) && (
                      <Badge variant="esgotado">
                        {product.stock === 0 ? 'Esgotado' : 'Baixo'}
                      </Badge>
                    )}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <Badge variant={product.isActive ? 'rosa' : 'esgotado'}>
                    {product.isActive ? 'Ativo' : 'Inativo'}
                  </Badge>
                </td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setStockProduct(product)}
                      aria-label={`Gerenciar estoque de ${product.name}`}
                      className="rounded-md p-1.5 text-texto-suave hover:bg-creme hover:text-foreground"
                    >
                      <Boxes className="size-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(product)}
                      aria-label={`Editar ${product.name}`}
                      className="rounded-md p-1.5 text-texto-suave hover:bg-creme hover:text-foreground"
                    >
                      <Pencil className="size-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(product)}
                      aria-label={`Excluir ${product.name}`}
                      className="rounded-md p-1.5 text-texto-suave hover:bg-destructive/10 hover:text-destructive"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <AdminPagination page={page} pages={pages} onPageChange={setPage} />

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Editar produto' : 'Novo produto'}
      >
        {error && (
          <p className="mb-4 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        )}
        <ProductForm
          product={editing}
          onSubmit={handleSubmit}
          submitting={submitting}
          maxImages={maxImages}
        />
      </Modal>

      <Modal
        open={!!stockProduct}
        onClose={() => setStockProduct(null)}
        title={stockProduct ? `Estoque — ${stockProduct.name}` : 'Estoque'}
      >
        {stockProduct && (
          <StockManager
            product={stockProduct}
            onChanged={() => void Promise.all([mutate(), mutateLowStock()])}
          />
        )}
      </Modal>
    </div>
  )
}
