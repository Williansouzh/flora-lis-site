import { useState } from 'react'
import useSWR from 'swr'
import { adminFetch } from '@/lib/api/admin-fetch'
import type { Product } from '@/types/product'
import { INITIAL_STOCK_FORM, stockPayload, type StockFormState, type StockLot, type StockMovement } from './stock-model'

const fetcher = (url: string) => adminFetch(url).then((response) => response.json())

export function useStockManager(product: Product, onChanged: () => void) {
  const { data, mutate, isLoading } = useSWR<{ movements: StockMovement[]; lots: StockLot[] }>(
    `/api/stock/${product.id}`, fetcher,
  )
  const [form, setForm] = useState<StockFormState>(INITIAL_STOCK_FORM)
  const [stock, setStock] = useState(product.stock)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const patch = (value: Partial<StockFormState>) => setForm((current) => ({ ...current, ...value }))

  async function submit() {
    setError(null)
    const payload = stockPayload(form)
    if (!payload.ok) { setError(payload.error); return }
    setSubmitting(true)
    try {
      const response = await adminFetch(`/api/stock/${product.id}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload.body),
      })
      const result = await response.json().catch(() => ({})) as { error?: string; product?: { stock?: number } }
      if (!response.ok) { setError(result.error ?? 'Erro ao atualizar estoque.'); return }
      setStock(result.product?.stock ?? stock)
      setForm((current) => ({ ...INITIAL_STOCK_FORM, action: current.action }))
      await mutate(); onChanged()
    } catch { setError('Erro de conexão. Tente novamente.') }
    finally { setSubmitting(false) }
  }

  return {
    form, patch, stock, submitting, error, submit, isLoading,
    movements: data?.movements ?? [], lots: data?.lots ?? [],
  }
}
