'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { Boxes, Pencil, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Modal } from '@/components/ui/modal'
import { ProductForm } from '@/components/admin/product-form'
import { StockManager } from '@/components/admin/stock-manager'
import { formatCurrency } from '@/lib/utils/format'
import { CATEGORY_LABELS, type Product } from '@/types/product'
import type { ProductFormValues } from '@/lib/validations/product'

const fetcher = (url: string) => fetch(url).then((r) => r.json())

const DEFAULT_LOW_STOCK = 3
const isLowStock = (p: Product) =>
  p.stock <= (p.lowStockThreshold ?? DEFAULT_LOW_STOCK)

export function ProductsManager({ initial }: { initial: Product[] }) {
  const { data, mutate } = useSWR<{ products: Product[] }>(
    '/api/products',
    fetcher,
    { fallbackData: { products: initial } },
  )
  const products = data?.products ?? []

  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Product | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [stockProduct, setStockProduct] = useState<Product | null>(null)

  const lowStockCount = products.filter(isLowStock).length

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
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error ?? 'Erro ao salvar produto.')
      }
      await mutate()
      setOpen(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro inesperado.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleDelete(product: Product) {
    if (!confirm(`Excluir "${product.name}"?`)) return
    await fetch(`/api/products/${product.id}`, { method: 'DELETE' })
    await mutate()
  }

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="font-heading text-3xl text-bordo">Produtos</h1>
          <p className="text-texto-suave">
            {products.length} produto(s) cadastrado(s).
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="size-4" />
          Novo produto
        </Button>
      </header>

      {lowStockCount > 0 && (
        <div className="flex items-center gap-2 rounded-lg border border-dourado/40 bg-dourado/10 px-4 py-3 text-sm text-bordo">
          <Boxes className="size-4 shrink-0" />
          <span>
            {lowStockCount} produto(s) com <strong>estoque baixo</strong> — revise a reposição.
          </span>
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-border bg-background">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border bg-creme/50 text-texto-suave">
            <tr>
              <th className="px-4 py-3 font-medium">Produto</th>
              <th className="px-4 py-3 font-medium">Categoria</th>
              <th className="px-4 py-3 font-medium">Preço</th>
              <th className="px-4 py-3 font-medium">Estoque</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {products.map((product) => (
              <tr key={product.id}>
                <td className="px-4 py-3 font-medium text-foreground">
                  {product.name}
                </td>
                <td className="px-4 py-3 text-texto-suave">
                  {CATEGORY_LABELS[product.category]}
                </td>
                <td className="px-4 py-3 text-foreground">
                  {formatCurrency(product.discountPrice ?? product.price)}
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
        />
      </Modal>

      <Modal
        open={!!stockProduct}
        onClose={() => setStockProduct(null)}
        title={stockProduct ? `Estoque — ${stockProduct.name}` : 'Estoque'}
      >
        {stockProduct && (
          <StockManager product={stockProduct} onChanged={() => void mutate()} />
        )}
      </Modal>
    </div>
  )
}
