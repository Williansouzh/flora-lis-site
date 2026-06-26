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

  /** Preço exibido no input, em reais (string para permitir edição). */
  const [priceInput, setPriceInput] = useState(
    (settings.giftCardPrice / 100).toFixed(2),
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  async function handleSave() {
    const parsed = parseFloat(priceInput.replace(',', '.'))
    if (isNaN(parsed) || parsed < 0) {
      setError('Informe um valor válido (≥ R$ 0,00).')
      return
    }
    const centavos = Math.round(parsed * 100)
    setSaving(true)
    setError(null)
    setSuccess(false)
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ giftCardPrice: centavos }),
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

      <div className="rounded-xl border border-border bg-background p-6">
        <h2 className="mb-1 font-medium text-foreground">Cartão com mensagem</h2>
        <p className="mb-4 text-sm text-texto-suave">
          Preço adicional cobrado quando o cliente solicita um cartão personalizado no checkout.
          Valor atual cobrado:{' '}
          <strong>{formatCurrency(settings.giftCardPrice)}</strong>.
        </p>

        <div className="flex items-end gap-4">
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
                onChange={(e) => {
                  setPriceInput(e.target.value)
                  setSuccess(false)
                }}
                placeholder="5,90"
                inputMode="decimal"
              />
            </div>
          </div>
          <Button onClick={handleSave} disabled={saving}>
            {saving && <LoaderCircle className="size-4 animate-spin" />}
            Salvar
          </Button>
        </div>

        {error && (
          <p className="mt-3 text-sm text-destructive">{error}</p>
        )}
        {success && (
          <p className="mt-3 text-sm text-green-700">
            Configuração salva com sucesso.
          </p>
        )}
      </div>
    </div>
  )
}
