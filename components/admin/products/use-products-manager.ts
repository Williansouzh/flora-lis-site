import { useEffect, useState } from 'react'
import useSWR from 'swr'
import { adminFetch } from '@/lib/api/admin-fetch'
import type { PaginatedProductsResult } from '@/lib/repositories/product.repository.api'
import type { Product } from '@/types/product'
import type { ProductFormValues } from '@/lib/validations/product'
import type { ProductSubmitResult } from '@/components/admin/product-form'
import { productsKey } from './product-model'

export interface ExpiringLot { id: string; productName: string; quantity: number; expiresAt: string | null }
const fetcher = (url: string) => adminFetch(url).then((response) => response.json())

export function useProductsManager(initial: PaginatedProductsResult) {
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [editing, setEditing] = useState<Product | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [stockProduct, setStockProduct] = useState<Product | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const timeout = setTimeout(() => { setDebouncedSearch(search); setPage(1) }, 300)
    return () => clearTimeout(timeout)
  }, [search])

  const listing = useSWR<PaginatedProductsResult>(productsKey(page, debouncedSearch), fetcher, {
    fallbackData: initial, keepPreviousData: true,
  })
  const expiring = useSWR<{ lots: ExpiringLot[] }>('/api/stock/expiring?days=7', fetcher)
  const lowStock = useSWR<{ count: number }>('/api/stock/low-count', fetcher)
  const refresh = () => Promise.all([listing.mutate(), lowStock.mutate()])

  function openCreate() { setEditing(null); setError(null); setFormOpen(true) }
  function openEdit(product: Product) { setEditing(product); setError(null); setFormOpen(true) }

  async function submit(values: ProductFormValues): Promise<ProductSubmitResult> {
    setSubmitting(true); setError(null)
    try {
      const payload = editing && values.category !== editing.category
        ? { ...values, categoryIds: undefined }
        : values
      const response = await adminFetch(editing ? `/api/products/${editing.id}` : '/api/products', {
        method: editing ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
      })
      if (!response.ok) {
        const body = await response.json().catch(() => ({})) as {
          error?: string
          issues?: { fieldErrors?: Record<string, string[] | undefined>; formErrors?: string[] }
        }
        // 422 traz QUAIS campos falharam (`issues`). Antes só `error` era lido, e a
        // tela dizia "Dados inválidos." sem apontar nada.
        const fieldErrors = Object.fromEntries(
          Object.entries(body.issues?.fieldErrors ?? {}).filter(([, messages]) => messages?.length),
        ) as Record<string, string[]>
        if (Object.keys(fieldErrors).length > 0) {
          setError('Alguns campos precisam de ajuste. Veja a lista no topo do formulário.')
          return { ok: false, fieldErrors }
        }
        setError(body.issues?.formErrors?.[0] ?? body.error ?? 'Erro ao salvar produto.')
        return { ok: false }
      }
      if (!editing) setPage(1)
      setFormOpen(false)
      await refresh()
      return { ok: true }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Erro inesperado.')
      return { ok: false }
    } finally { setSubmitting(false) }
  }

  async function remove(product: Product) {
    if (!confirm(`Excluir "${product.name}"?`)) return
    const response = await adminFetch(`/api/products/${product.id}`, { method: 'DELETE' })
    if (!response.ok) {
      const body = await response.json().catch(() => ({})) as { error?: string }
      setError(body.error ?? 'Erro ao excluir produto.')
      return
    }
    await refresh()
  }

  return {
    page, setPage, search, setSearch, editing, formOpen, setFormOpen, stockProduct, setStockProduct,
    submitting, error, openCreate, openEdit, submit, remove, refresh,
    products: listing.data?.products ?? [], total: listing.data?.total ?? 0, pages: listing.data?.pages ?? 1,
    expiringLots: expiring.data?.lots ?? [], lowStockCount: lowStock.data?.count ?? 0,
  }
}
