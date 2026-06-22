'use client'

import { useState, type FormEvent } from 'react'
import useSWR from 'swr'
import { LoaderCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { formatDateTime } from '@/lib/utils/format'
import type { Product } from '@/types/product'

type MovementType = 'venda' | 'entrada' | 'ajuste' | 'perda'

interface StockMovement {
  id: string
  type: MovementType
  delta: number
  resultingStock: number
  note: string
  by: string
  createdAt: string
}

const TYPE_LABELS: Record<MovementType, string> = {
  venda: 'Venda',
  entrada: 'Entrada',
  ajuste: 'Ajuste',
  perda: 'Perda',
}

const TYPE_VARIANT: Record<MovementType, 'rosa' | 'dourado' | 'vinho' | 'esgotado'> = {
  entrada: 'rosa',
  venda: 'dourado',
  ajuste: 'vinho',
  perda: 'esgotado',
}

const fetcher = (url: string) => fetch(url).then((r) => r.json())

/** Gestão de estoque de um produto: entrada/ajuste/perda + histórico (ledger). */
export function StockManager({
  product,
  onChanged,
}: {
  product: Product
  onChanged: () => void
}) {
  const { data, mutate, isLoading } = useSWR<{ movements: StockMovement[] }>(
    `/api/stock/${product.id}`,
    fetcher,
  )
  const movements = data?.movements ?? []

  const [action, setAction] = useState<'restock' | 'adjust' | 'loss'>('restock')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [stock, setStock] = useState(product.stock)

  const isAdjust = action === 'adjust'

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const n = Number(amount)
    if (!Number.isInteger(n) || (isAdjust ? n === 0 : n <= 0)) {
      setError(isAdjust ? 'Informe uma variação inteira ≠ 0.' : 'Informe uma quantidade inteira positiva.')
      return
    }
    setSubmitting(true)
    try {
      const body = isAdjust
        ? { action, delta: n, note }
        : { action, quantity: n, note }
      const res = await fetch(`/api/stock/${product.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const result = await res.json()
      if (!res.ok) {
        setError(result.error ?? 'Erro ao atualizar estoque.')
        return
      }
      setStock(result.product?.stock ?? stock)
      setAmount('')
      setNote('')
      await mutate()
      onChanged()
    } catch {
      setError('Erro de conexão. Tente novamente.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between rounded-lg bg-creme/60 px-4 py-3">
        <span className="text-sm text-texto-suave">Estoque atual</span>
        <span className="font-heading text-2xl text-bordo">{stock}</span>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="stock-action">Operação</Label>
            <NativeSelect
              id="stock-action"
              value={action}
              onChange={(e) => setAction(e.target.value as typeof action)}
            >
              <option value="restock">Entrada (reposição)</option>
              <option value="adjust">Ajuste (±)</option>
              <option value="loss">Perda / descarte</option>
            </NativeSelect>
          </div>
          <div>
            <Label htmlFor="stock-amount">
              {isAdjust ? 'Variação (±)' : 'Quantidade'}
            </Label>
            <Input
              id="stock-amount"
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={isAdjust ? 'ex: -2' : 'ex: 10'}
            />
          </div>
        </div>
        <div>
          <Label htmlFor="stock-note">Observação (opcional)</Label>
          <Input
            id="stock-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={isAdjust ? 'Contagem de inventário' : action === 'loss' ? 'Flores murchas' : 'Compra do fornecedor'}
          />
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" disabled={submitting}>
          {submitting && <LoaderCircle className="size-4 animate-spin" />}
          Registrar
        </Button>
      </form>

      <div>
        <h3 className="mb-2 font-medium text-foreground">Histórico</h3>
        {isLoading ? (
          <p className="text-sm text-texto-suave">Carregando…</p>
        ) : movements.length === 0 ? (
          <p className="text-sm text-texto-suave">Nenhuma movimentação ainda.</p>
        ) : (
          <ul className="max-h-64 space-y-2 overflow-y-auto pr-1">
            {movements.map((m) => (
              <li
                key={m.id}
                className="flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2 text-sm"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Badge variant={TYPE_VARIANT[m.type]}>{TYPE_LABELS[m.type]}</Badge>
                    <span className={m.delta < 0 ? 'text-destructive' : 'text-foreground'}>
                      {m.delta > 0 ? `+${m.delta}` : m.delta}
                    </span>
                    <span className="text-texto-suave">→ {m.resultingStock}</span>
                  </div>
                  {m.note && <p className="truncate text-xs text-texto-suave">{m.note}</p>}
                </div>
                <div className="shrink-0 text-right text-xs text-texto-suave">
                  <p>{formatDateTime(m.createdAt)}</p>
                  <p>{m.by}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
