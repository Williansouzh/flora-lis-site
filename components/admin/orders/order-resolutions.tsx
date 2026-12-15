'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import useSWR from 'swr'
import { LoaderCircle, PackageX, Repeat } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { NativeSelect } from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { adminFetch } from '@/lib/api/admin-fetch'
import { formatCurrency } from '@/lib/utils/format'
import type { Order } from '@/types/order'

const fetcher = (url: string) => adminFetch(url).then((r) => r.json())

type Mode = null | 'refund' | 'substitution'

/**
 * Painel de devolução/substituição de um pedido: histórico das resoluções já
 * feitas + formulários para registrar uma nova. As regras (teto de reembolso,
 * estoque do substituto) são validadas na API; aqui só coletamos e mostramos
 * erros. Só faz sentido para pedido pago — o pai decide quando renderizar.
 */
export function OrderResolutions({
  order,
  onChanged,
}: {
  order: Order
  onChanged: () => void
}) {
  const t = useTranslations('admin.orders')
  const [mode, setMode] = useState<Mode>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const resolutions = order.resolutions ?? []
  const refunded = order.refundedAmount ?? 0
  const refundable = order.total - refunded

  async function submit(path: string, body: unknown) {
    setBusy(true)
    setError(null)
    try {
      const res = await adminFetch(`/api/orders/${order.id}/resolutions/${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string; message?: string } | null
        throw new Error(data?.error ?? data?.message ?? 'Não foi possível concluir.')
      }
      setMode(null)
      onChanged()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro inesperado.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-4 border-t border-border pt-4">
      <p className="mb-2 font-medium text-foreground">{t('resolution.title')}</p>

      {resolutions.length > 0 && (
        <ul className="mb-3 space-y-2">
          {resolutions.map((r, i) => (
            <li key={i} className="rounded-md bg-creme/50 px-3 py-2 text-xs text-texto-suave">
              <span className="flex items-center gap-2">
                <Badge variant={r.type === 'refund' ? 'esgotado' : 'vinho'}>
                  {r.type === 'refund' ? 'Devolução' : 'Substituição'}
                </Badge>
                {r.type === 'refund' ? (
                  <span className="font-medium text-foreground">
                    {formatCurrency(r.amount)} {r.method === 'gateway' ? '(gateway)' : '(manual)'}
                  </span>
                ) : (
                  <span className="font-medium text-foreground">
                    {r.items[0]?.name} → {r.substitute?.name} ({r.substitute?.quantity}×)
                  </span>
                )}
              </span>
              <span className="mt-1 block">
                {r.reason}
                {r.restocked ? ' · itens devolvidos ao estoque' : ''}
                {' · '}
                {new Date(r.createdAt).toLocaleDateString('pt-BR')}
                {r.createdBy ? ` · ${r.createdBy}` : ''}
              </span>
            </li>
          ))}
        </ul>
      )}

      {refunded > 0 && (
        <p className="mb-2 text-xs text-texto-suave">
          {t('resolution.refunded')} <strong>{formatCurrency(refunded)}</strong> de {formatCurrency(order.total)}
        </p>
      )}

      {mode === null && (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setError(null)
              setMode('refund')
            }}
            disabled={order.paymentStatus !== 'approved' || refundable <= 0}
          >
            <PackageX className="size-4" /> {t('resolution.registerRefund')}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setError(null)
              setMode('substitution')
            }}
          >
            <Repeat className="size-4" /> {t('resolution.replaceItem')}
          </Button>
        </div>
      )}
      {mode === null && order.paymentStatus !== 'approved' && (
        <p className="mt-1 text-xs text-texto-suave">
          {t('resolution.refundOnlyApproved')}
        </p>
      )}

      {mode === 'refund' && (
        <RefundForm
          order={order}
          refundable={refundable}
          busy={busy}
          error={error}
          onCancel={() => setMode(null)}
          onSubmit={(body) => submit('refund', body)}
        />
      )}
      {mode === 'substitution' && (
        <SubstitutionForm
          order={order}
          busy={busy}
          error={error}
          onCancel={() => setMode(null)}
          onSubmit={(body) => submit('substitution', body)}
        />
      )}
    </div>
  )
}

function RefundForm({
  order,
  refundable,
  busy,
  error,
  onCancel,
  onSubmit,
}: {
  order: Order
  refundable: number
  busy: boolean
  error: string | null
  onCancel: () => void
  onSubmit: (body: unknown) => void
}) {
  const t = useTranslations('admin.orders')
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [returned, setReturned] = useState<Record<string, boolean>>({})

  function handle() {
    const cents = Math.round(Number(amount) * 100)
    const items = order.items
      .filter((it) => returned[`${it.productId}`])
      .map((it) => ({ productId: it.productId, quantity: it.quantity }))
    onSubmit({ amount: cents, reason: reason.trim(), items, restock: items.length > 0 })
  }

  const cents = Math.round(Number(amount) * 100)
  const valid = cents > 0 && cents <= refundable && reason.trim().length >= 3

  return (
    <div className="mt-3 space-y-3 rounded-lg border border-border p-3">
      <div>
        <Label htmlFor={`refund-amount-${order.id}`}>{t('resolution.refundAmount')}</Label>
        <Input
          id={`refund-amount-${order.id}`}
          type="number"
          inputMode="decimal"
          min="0"
          step="0.01"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder={`até ${formatCurrency(refundable)}`}
        />
      </div>
      <div>
        <Label htmlFor={`refund-reason-${order.id}`}>{t('resolution.reason')}</Label>
        <Textarea
          id={`refund-reason-${order.id}`}
          rows={2}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={t('resolution.reasonPlaceholder')}
        />
      </div>
      <fieldset className="space-y-1">
        <legend className="text-xs text-texto-suave">{t('resolution.restock')}</legend>
        {order.items.map((it) => (
          <label key={it.productId} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={!!returned[it.productId]}
              onChange={(e) =>
                setReturned((prev) => ({ ...prev, [it.productId]: e.target.checked }))
              }
            />
            {it.quantity}× {it.name}
          </label>
        ))}
      </fieldset>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <div className="flex gap-2">
        <Button size="sm" onClick={handle} disabled={busy || !valid}>
          {busy && <LoaderCircle className="size-4 animate-spin" />}
          Confirmar devolução
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancel} disabled={busy}>{t('resolution.cancel')}</Button>
      </div>
    </div>
  )
}

function SubstitutionForm({
  order,
  busy,
  error,
  onCancel,
  onSubmit,
}: {
  order: Order
  busy: boolean
  error: string | null
  onCancel: () => void
  onSubmit: (body: unknown) => void
}) {
  const t = useTranslations('admin.orders')
  const { data } = useSWR<{ products: { id: string; name: string }[] }>(
    '/api/products?limit=100',
    fetcher,
  )
  const products = data?.products ?? []
  const [originalProductId, setOriginal] = useState(order.items[0]?.productId ?? '')
  const [substituteProductId, setSubstitute] = useState('')
  const [quantity, setQuantity] = useState('1')
  const [reason, setReason] = useState('')
  const [restockOriginal, setRestock] = useState(false)

  const original = order.items.find((it) => it.productId === originalProductId)
  const qty = Number(quantity)
  const valid =
    !!originalProductId &&
    !!substituteProductId &&
    substituteProductId !== originalProductId &&
    Number.isInteger(qty) &&
    qty >= 1 &&
    qty <= (original?.quantity ?? 0) &&
    reason.trim().length >= 3

  return (
    <div className="mt-3 space-y-3 rounded-lg border border-border p-3">
      <div>
        <Label htmlFor={`sub-original-${order.id}`}>{t('resolution.itemToReplace')}</Label>
        <NativeSelect
          id={`sub-original-${order.id}`}
          value={originalProductId}
          onChange={(e) => setOriginal(e.target.value)}
        >
          {order.items.map((it) => (
            <option key={it.productId} value={it.productId}>
              {it.name} ({it.quantity}×)
            </option>
          ))}
        </NativeSelect>
      </div>
      <div>
        <Label htmlFor={`sub-new-${order.id}`}>{t('substitution.replaceWith')}</Label>
        <NativeSelect
          id={`sub-new-${order.id}`}
          value={substituteProductId}
          onChange={(e) => setSubstitute(e.target.value)}
        >
          <option value="">{t('substitution.selectProduct')}</option>
          {products
            .filter((p) => p.id !== originalProductId)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
        </NativeSelect>
      </div>
      <div>
        <Label htmlFor={`sub-qty-${order.id}`}>{t('substitution.quantity')}</Label>
        <Input
          id={`sub-qty-${order.id}`}
          type="number"
          inputMode="numeric"
          min="1"
          max={original?.quantity ?? 1}
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          className="w-24"
        />
      </div>
      <div>
        <Label htmlFor={`sub-reason-${order.id}`}>{t('resolution.reason')}</Label>
        <Textarea
          id={`sub-reason-${order.id}`}
          rows={2}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={t('resolution.replacementPlaceholder')}
        />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={restockOriginal}
          onChange={(e) => setRestock(e.target.checked)}
        />{t('substitution.restockOriginal')}</label>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <div className="flex gap-2">
        <Button
          size="sm"
          onClick={() =>
            onSubmit({
              originalProductId,
              substituteProductId,
              quantity: qty,
              reason: reason.trim(),
              restockOriginal,
            })
          }
          disabled={busy || !valid}
        >
          {busy && <LoaderCircle className="size-4 animate-spin" />}
          Confirmar substituição
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancel} disabled={busy}>{t('resolution.cancel')}</Button>
      </div>
    </div>
  )
}
