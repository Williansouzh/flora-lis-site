'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { LoaderCircle, Settings } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatCurrency } from '@/lib/utils/format'
import type { AppSettings } from '@/lib/repositories/settings.repository.api'

const fetcher = (url: string) => fetch(url).then((r) => r.json())

export function SettingsManager({ initial }: { initial: AppSettings }) {
  const { data, mutate } = useSWR<{ settings: AppSettings }>(
    '/api/admin/settings',
    fetcher,
    { fallbackData: { settings: initial } },
  )
  const settings = data?.settings ?? initial

  const [priceInput, setPriceInput] = useState(
    (settings.giftCardPrice / 100).toFixed(2),
  )
  const [deliveryFeeInput, setDeliveryFeeInput] = useState(
    ((settings.deliveryFee ?? 0) / 100).toFixed(2),
  )
  const [alertEmails, setAlertEmails] = useState(settings.alertEmails ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  async function handleSave() {
    const giftCardPrice = Math.round(parseFloat(priceInput.replace(',', '.')) * 100)
    const deliveryFee = Math.round(parseFloat(deliveryFeeInput.replace(',', '.')) * 100)

    if (isNaN(giftCardPrice) || giftCardPrice < 0 || isNaN(deliveryFee) || deliveryFee < 0) {
      setError('Informe valores válidos (≥ R$ 0,00).')
      return
    }

    setSaving(true)
    setError(null)
    setSuccess(false)
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ giftCardPrice, deliveryFee, alertEmails }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error ?? 'Erro ao salvar configuração.')
      }
      await mutate()
      setSuccess(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro inesperado.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-8">
      <header className="flex items-center gap-3">
        <Settings className="size-6 text-bordo" />
        <div>
          <h1 className="font-heading text-3xl text-bordo">Configurações</h1>
          <p className="text-texto-suave">Ajustes gerais da loja.</p>
        </div>
      </header>

      <div className="rounded-xl border border-border bg-background p-6 space-y-6">
        <div>
          <h2 className="mb-1 font-medium text-foreground">Cartão com mensagem</h2>
          <p className="mb-3 text-sm text-texto-suave">
            Preço adicional cobrado quando o cliente solicita um cartão personalizado. Atual:{' '}
            <strong>{formatCurrency(settings.giftCardPrice)}</strong>.
          </p>
          <div className="w-48">
            <Label htmlFor="gift-card-price">Preço (R$)</Label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-texto-suave">
                R$
              </span>
              <Input
                id="gift-card-price"
                className="pl-9"
                value={priceInput}
                onChange={(e) => { setPriceInput(e.target.value); setSuccess(false) }}
                placeholder="5,90"
                inputMode="decimal"
              />
            </div>
          </div>
        </div>

        <div>
          <h2 className="mb-1 font-medium text-foreground">Taxa de entrega</h2>
          <p className="mb-3 text-sm text-texto-suave">
            Cobrado automaticamente em pedidos com entrega. Use R$ 0,00 para frete grátis. Atual:{' '}
            <strong>{formatCurrency(settings.deliveryFee ?? 0)}</strong>.
          </p>
          <div className="w-48">
            <Label htmlFor="delivery-fee">Taxa (R$)</Label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-texto-suave">
                R$
              </span>
              <Input
                id="delivery-fee"
                className="pl-9"
                value={deliveryFeeInput}
                onChange={(e) => { setDeliveryFeeInput(e.target.value); setSuccess(false) }}
                placeholder="15,00"
                inputMode="decimal"
              />
            </div>
          </div>
        </div>

        <div>
          <h2 className="mb-1 font-medium text-foreground">Emails de alerta de estoque</h2>
          <p className="mb-3 text-sm text-texto-suave">
            Endereços que receberão alertas quando lotes estiverem próximos do vencimento. Separe com vírgula.
          </p>
          <Input
            value={alertEmails}
            onChange={(e) => { setAlertEmails(e.target.value); setSuccess(false) }}
            placeholder="admin@floraelis.com.br, gerente@floraelis.com.br"
          />
        </div>

        <div className="flex items-center gap-4">
          <Button onClick={handleSave} disabled={saving}>
            {saving && <LoaderCircle className="size-4 animate-spin" />}
            Salvar configurações
          </Button>
          {error && <p className="text-sm text-destructive">{error}</p>}
          {success && <p className="text-sm text-green-700">Salvo com sucesso.</p>}
        </div>
      </div>
    </div>
  )
}
