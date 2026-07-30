'use client'

import { useMemo, useState } from 'react'
import useSWR from 'swr'
import { LoaderCircle, Minus, Plus, Search, Trash2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/select'
import { adminFetch } from '@/lib/api/admin-fetch'
import { formatCurrency } from '@/lib/utils/format'
import type { Product } from '@/types/product'
import {
  POS_PAYMENT_LABELS,
  POS_PAYMENT_METHODS,
  type PosPaymentMethod,
} from '@/types/order'

const fetcher = (url: string) => adminFetch(url).then((r) => r.json())

interface Line {
  key: string
  productId: string
  name: string
  variantLabel: string | null
  unitPrice: number
  quantity: number
  maxStock: number
}
interface Pay {
  method: PosPaymentMethod
  amount: number
}

const toCents = (reais: string): number => {
  const n = Number(reais.replace(',', '.'))
  return reais.trim() && Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : 0
}
const effPrice = (p: Product) => p.discountPrice ?? p.price

/**
 * Terminal de PDV (venda no balcão, não fiscal). Busca de produto → comanda →
 * pagamento (dinheiro com troco, Pix, cartão — e dividido) → finaliza. Cria um
 * pedido já pago e abre o recibo para impressão. As regras de preço e estoque
 * são reconferidas na API; aqui a validação é só conveniência.
 */
export function PdvTerminal() {
  const { data } = useSWR<{ products: Product[] }>('/api/products?limit=100', fetcher)
  const products = useMemo(() => data?.products ?? [], [data])

  const [search, setSearch] = useState('')
  const [cart, setCart] = useState<Line[]>([])
  const [discountReais, setDiscountReais] = useState('')
  const [payments, setPayments] = useState<Pay[]>([])
  const [cashReceived, setCashReceived] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return products
      .filter((p) => p.isActive)
      .filter((p) => !q || p.name.toLowerCase().includes(q))
      .slice(0, 60)
  }, [products, search])

  const subtotal = cart.reduce((s, l) => s + l.unitPrice * l.quantity, 0)
  const discount = Math.min(toCents(discountReais), subtotal)
  const total = subtotal - discount
  const paid = payments.reduce((s, p) => s + p.amount, 0)
  const remaining = total - paid
  const cashPaid = payments.filter((p) => p.method === 'dinheiro').reduce((s, p) => s + p.amount, 0)
  const change = Math.max(0, toCents(cashReceived) - cashPaid)
  const canFinish = total > 0 && remaining === 0 && !busy

  function addLine(product: Product, variantLabel: string | null, unitPrice: number) {
    setError(null)
    setCart((prev) => {
      const key = `${product.id}:${variantLabel ?? ''}`
      const found = prev.find((l) => l.key === key)
      if (found) {
        if (found.quantity >= found.maxStock) return prev
        return prev.map((l) => (l.key === key ? { ...l, quantity: l.quantity + 1 } : l))
      }
      return [
        ...prev,
        { key, productId: product.id, name: product.name, variantLabel, unitPrice, quantity: 1, maxStock: product.stock },
      ]
    })
  }
  function changeQty(key: string, delta: number) {
    setCart((prev) =>
      prev
        .map((l) => (l.key === key ? { ...l, quantity: Math.min(l.maxStock, Math.max(1, l.quantity + delta)) } : l))
        .filter((l) => l.quantity > 0),
    )
  }
  const removeLine = (key: string) => setCart((prev) => prev.filter((l) => l.key !== key))

  function addPayment(method: PosPaymentMethod) {
    setPayments((prev) => [...prev, { method, amount: Math.max(0, remaining) }])
  }
  function setPayment(i: number, patch: Partial<Pay>) {
    setPayments((prev) => prev.map((p, idx) => (idx === i ? { ...p, ...patch } : p)))
  }
  const removePayment = (i: number) => setPayments((prev) => prev.filter((_, idx) => idx !== i))

  function reset() {
    setCart([]); setDiscountReais(''); setPayments([]); setCashReceived(''); setError(null)
  }

  async function finalize() {
    setBusy(true); setError(null)
    try {
      const res = await adminFetch('/api/orders/pos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: cart.map((l) => ({ productId: l.productId, variantLabel: l.variantLabel, quantity: l.quantity })),
          payments: payments.map((p) => ({ method: p.method, amount: p.amount })),
          discount,
        }),
      })
      const body = (await res.json().catch(() => null)) as { order?: { id: string }; error?: string } | null
      if (!res.ok || !body?.order) throw new Error(body?.error ?? 'Não foi possível concluir a venda.')
      window.open(`/admin/pedidos/${body.order.id}/recibo`, '_blank', 'noopener')
      reset()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro inesperado.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_23rem]">
      {/* Catálogo */}
      <section>
        <div className="relative mb-4">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-texto-suave" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar produto…"
            className="pl-9"
            aria-label="Buscar produto"
          />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
          {filtered.map((p) => {
            const out = p.stock <= 0
            const hasVar = !!p.variants?.length
            return (
              <div key={p.id} className={`rounded-lg border border-border bg-background p-3 ${out ? 'opacity-45' : ''}`}>
                <p className="line-clamp-2 text-sm font-medium text-foreground">{p.name}</p>
                <p className="mt-0.5 text-xs text-texto-suave">
                  {out ? 'Sem estoque' : `${formatCurrency(effPrice(p))} · ${p.stock} un.`}
                </p>
                {!out && (
                  hasVar ? (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {p.variants!.map((v) => (
                        <button key={v.label} type="button" onClick={() => addLine(p, v.label, v.price)}
                          className="rounded border border-border px-2 py-0.5 text-xs text-vinho hover:border-vinho">
                          {v.label}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <button type="button" onClick={() => addLine(p, null, effPrice(p))}
                      className="mt-2 inline-flex items-center gap-1 rounded border border-border px-2 py-1 text-xs text-vinho hover:border-vinho">
                      <Plus className="size-3" /> Adicionar
                    </button>
                  )
                )}
              </div>
            )
          })}
          {filtered.length === 0 && (
            <p className="col-span-full py-8 text-center text-sm text-texto-suave">Nenhum produto encontrado.</p>
          )}
        </div>
      </section>

      {/* Comanda + pagamento */}
      <aside className="flex flex-col gap-4 lg:sticky lg:top-4 lg:self-start">
        <div className="rounded-xl border border-border bg-background p-4">
          <h2 className="mb-3 font-heading text-lg text-bordo">Comanda</h2>
          {cart.length === 0 ? (
            <p className="py-6 text-center text-sm text-texto-suave">Adicione produtos para iniciar a venda.</p>
          ) : (
            <ul className="space-y-2">
              {cart.map((l) => (
                <li key={l.key} className="flex items-center gap-2 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-foreground">{l.name}{l.variantLabel ? ` · ${l.variantLabel}` : ''}</p>
                    <p className="text-xs text-texto-suave">{formatCurrency(l.unitPrice)}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button type="button" aria-label="Diminuir" onClick={() => changeQty(l.key, -1)} className="grid size-6 place-items-center rounded border border-border hover:border-vinho"><Minus className="size-3" /></button>
                    <span className="w-6 text-center tabular-nums">{l.quantity}</span>
                    <button type="button" aria-label="Aumentar" onClick={() => changeQty(l.key, 1)} className="grid size-6 place-items-center rounded border border-border hover:border-vinho"><Plus className="size-3" /></button>
                  </div>
                  <span className="w-16 text-right tabular-nums text-foreground">{formatCurrency(l.unitPrice * l.quantity)}</span>
                  <button type="button" aria-label="Remover" onClick={() => removeLine(l.key)} className="text-texto-suave hover:text-destructive"><Trash2 className="size-3.5" /></button>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-4 space-y-1.5 border-t border-border pt-3 text-sm">
            <div className="flex justify-between text-texto-suave"><span>Subtotal</span><span className="tabular-nums">{formatCurrency(subtotal)}</span></div>
            <div className="flex items-center justify-between text-texto-suave">
              <label htmlFor="pdv-desc">Desconto (R$)</label>
              <input id="pdv-desc" type="number" min="0" step="0.01" value={discountReais}
                onChange={(e) => setDiscountReais(e.target.value)}
                className="w-24 rounded border border-border bg-transparent px-2 py-1 text-right tabular-nums" placeholder="0,00" />
            </div>
            <div className="flex justify-between border-t border-border pt-2 text-base font-semibold text-bordo">
              <span>Total</span><span className="tabular-nums">{formatCurrency(total)}</span>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-background p-4">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-heading text-lg text-bordo">Pagamento</h2>
            <span className={`text-xs tabular-nums ${remaining === 0 ? 'text-texto-suave' : 'text-destructive'}`}>
              {remaining > 0 ? `Falta ${formatCurrency(remaining)}` : remaining < 0 ? `Excede ${formatCurrency(-remaining)}` : 'Quitado'}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {POS_PAYMENT_METHODS.map((m) => (
              <button key={m} type="button" onClick={() => addPayment(m)} disabled={total <= 0}
                className="rounded-lg border border-border px-2.5 py-1 text-xs text-foreground hover:border-vinho disabled:opacity-40">
                + {POS_PAYMENT_LABELS[m]}
              </button>
            ))}
          </div>

          {payments.length > 0 && (
            <ul className="mt-3 space-y-2">
              {payments.map((p, i) => (
                <li key={i} className="flex items-center gap-2">
                  <NativeSelect value={p.method} onChange={(e) => setPayment(i, { method: e.target.value as PosPaymentMethod })} className="flex-1 text-sm">
                    {POS_PAYMENT_METHODS.map((m) => <option key={m} value={m}>{POS_PAYMENT_LABELS[m]}</option>)}
                  </NativeSelect>
                  <input type="number" min="0" step="0.01" value={p.amount ? (p.amount / 100).toString() : ''}
                    onChange={(e) => setPayment(i, { amount: toCents(e.target.value) })}
                    className="w-24 rounded border border-border bg-transparent px-2 py-1.5 text-right text-sm tabular-nums" placeholder="0,00" aria-label="Valor" />
                  <button type="button" aria-label="Remover forma" onClick={() => removePayment(i)} className="text-texto-suave hover:text-destructive"><X className="size-4" /></button>
                </li>
              ))}
            </ul>
          )}

          {payments.some((p) => p.method === 'dinheiro') && (
            <div className="mt-3 flex items-center justify-between rounded-lg bg-creme/50 px-3 py-2 text-sm">
              <label htmlFor="pdv-cash" className="text-texto-suave">Recebido em dinheiro</label>
              <input id="pdv-cash" type="number" min="0" step="0.01" value={cashReceived}
                onChange={(e) => setCashReceived(e.target.value)}
                className="w-24 rounded border border-border bg-transparent px-2 py-1 text-right tabular-nums" placeholder="0,00" />
            </div>
          )}
          {change > 0 && (
            <p className="mt-1.5 flex justify-between text-sm font-medium text-foreground"><span>Troco</span><span className="tabular-nums">{formatCurrency(change)}</span></p>
          )}

          {error && <p className="mt-3 text-sm text-destructive">{error}</p>}

          <div className="mt-4 flex gap-2">
            <Button onClick={finalize} disabled={!canFinish} className="flex-1">
              {busy && <LoaderCircle className="size-4 animate-spin" />}
              Finalizar venda
            </Button>
            {(cart.length > 0 || payments.length > 0) && (
              <Button variant="ghost" onClick={reset} disabled={busy}>Limpar</Button>
            )}
          </div>
        </div>
      </aside>
    </div>
  )
}
