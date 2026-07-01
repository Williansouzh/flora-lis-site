'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { CreditCard, LoaderCircle, MessageCircle, Settings, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/select'
import { formatCurrency } from '@/lib/utils/format'
import type { AdminAppSettings } from '@/lib/repositories/settings.repository.api'

const fetcher = (url: string) => fetch(url).then((r) => r.json())

export function SettingsManager({ initial }: { initial: AdminAppSettings }) {
  const { data, mutate } = useSWR<{ settings: AdminAppSettings }>(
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
  const [paymentGateway, setPaymentGateway] = useState<'none' | 'mercadopago'>(
    (settings.paymentGateway as 'none' | 'mercadopago') ?? 'none',
  )
  const [mpToken, setMpToken] = useState(settings.mercadoPagoAccessToken ?? '')
  const [whatsappNumber, setWhatsappNumber] = useState(settings.whatsappNumber ?? '')
  const [deliveryCutoff, setDeliveryCutoff] = useState(
    String(settings.deliveryTimeCutoffHour ?? 16),
  )

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  function markChanged() { setSuccess(false) }

  async function handleSave() {
    const giftCardPrice = Math.round(parseFloat(priceInput.replace(',', '.')) * 100)
    const deliveryFee = Math.round(parseFloat(deliveryFeeInput.replace(',', '.')) * 100)
    const deliveryTimeCutoffHour = parseInt(deliveryCutoff, 10)

    if (isNaN(giftCardPrice) || giftCardPrice < 0 || isNaN(deliveryFee) || deliveryFee < 0) {
      setError('Informe valores válidos (≥ R$ 0,00).')
      return
    }
    if (isNaN(deliveryTimeCutoffHour) || deliveryTimeCutoffHour < 0 || deliveryTimeCutoffHour > 23) {
      setError('Hora de corte inválida (0–23).')
      return
    }

    setSaving(true)
    setError(null)
    setSuccess(false)
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          giftCardPrice,
          deliveryFee,
          alertEmails,
          paymentGateway,
          mercadoPagoAccessToken: mpToken,
          whatsappNumber,
          deliveryTimeCutoffHour,
        }),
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

      <div className="space-y-6">
        {/* ─── Cartão com mensagem ─── */}
        <section className="rounded-xl border border-border bg-background p-6 space-y-4">
          <h2 className="font-heading text-lg text-foreground">Cartão com mensagem</h2>
          <div>
            <p className="mb-3 text-sm text-texto-suave">
              Preço adicional cobrado quando o cliente solicita um cartão personalizado. Atual:{' '}
              <strong>{formatCurrency(settings.giftCardPrice)}</strong>.
            </p>
            <div className="w-48">
              <Label htmlFor="gift-card-price">Preço (R$)</Label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-texto-suave">R$</span>
                <Input
                  id="gift-card-price"
                  className="pl-9"
                  value={priceInput}
                  onChange={(e) => { setPriceInput(e.target.value); markChanged() }}
                  placeholder="5,90"
                  inputMode="decimal"
                />
              </div>
            </div>
          </div>
        </section>

        {/* ─── Entrega ─── */}
        <section className="rounded-xl border border-border bg-background p-6 space-y-4">
          <h2 className="font-heading text-lg text-foreground">Entrega</h2>
          <div>
            <p className="mb-3 text-sm text-texto-suave">
              Taxa cobrada em pedidos com entrega. Use R$ 0,00 para frete grátis. Atual:{' '}
              <strong>{formatCurrency(settings.deliveryFee ?? 0)}</strong>.
            </p>
            <div className="w-48">
              <Label htmlFor="delivery-fee">Taxa de entrega (R$)</Label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-texto-suave">R$</span>
                <Input
                  id="delivery-fee"
                  className="pl-9"
                  value={deliveryFeeInput}
                  onChange={(e) => { setDeliveryFeeInput(e.target.value); markChanged() }}
                  placeholder="15,00"
                  inputMode="decimal"
                />
              </div>
            </div>
          </div>
          <div>
            <Label htmlFor="delivery-cutoff">Hora de corte para entrega no mesmo dia (0–23h)</Label>
            <p className="mb-2 text-xs text-texto-suave">
              Após este horário, o cliente não poderá selecionar o dia atual como data de entrega.
            </p>
            <Input
              id="delivery-cutoff"
              type="number"
              min={0}
              max={23}
              value={deliveryCutoff}
              onChange={(e) => { setDeliveryCutoff(e.target.value); markChanged() }}
              className="w-24"
            />
          </div>
        </section>

        {/* ─── WhatsApp ─── */}
        <section className="rounded-xl border border-border bg-background p-6 space-y-4">
          <div className="flex items-center gap-2">
            <MessageCircle className="size-5 text-green-600" />
            <h2 className="font-heading text-lg text-foreground">WhatsApp</h2>
          </div>
          <div>
            <Label htmlFor="whatsapp-number">Número da loja (formato internacional, somente dígitos)</Label>
            <p className="mb-2 text-xs text-texto-suave">
              Exibido no botão flutuante do site e nos links de confirmação. Ex: 5511999999999
            </p>
            <Input
              id="whatsapp-number"
              placeholder="5511999999999"
              value={whatsappNumber}
              onChange={(e) => { setWhatsappNumber(e.target.value.replace(/\D/g, '')); markChanged() }}
              inputMode="numeric"
              className="max-w-xs"
            />
          </div>
        </section>

        {/* ─── Pagamento ─── */}
        <section className="rounded-xl border border-border bg-background p-6 space-y-4">
          <div className="flex items-center gap-2">
            <CreditCard className="size-5 text-bordo" />
            <h2 className="font-heading text-lg text-foreground">Pagamento</h2>
          </div>
          <div>
            <Label htmlFor="payment-gateway">Gateway de pagamento</Label>
            <p className="mb-2 text-xs text-texto-suave">
              <strong>Nenhum</strong>: fluxo pelo WhatsApp (confirmação manual).{' '}
              <strong>Mercado Pago</strong>: Pix e cartão com confirmação automática via webhook.
            </p>
            <NativeSelect
              id="payment-gateway"
              value={paymentGateway}
              onChange={(e) => { setPaymentGateway(e.target.value as 'none' | 'mercadopago'); markChanged() }}
              className="max-w-xs"
            >
              <option value="none">Nenhum (WhatsApp)</option>
              <option value="mercadopago">Mercado Pago</option>
            </NativeSelect>
          </div>

          {paymentGateway === 'mercadopago' && (
            <div className="rounded-lg border border-dourado/40 bg-dourado/5 p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-medium text-bordo">
                <ShieldCheck className="size-4" />
                Access Token do Mercado Pago
              </div>
              <p className="text-xs text-texto-suave">
                Acesse: Mercado Pago → Desenvolvedores → Credenciais → Access Token de Produção.{' '}
                Configure o webhook: <code className="rounded bg-creme px-1">https://SEU_DOMINIO/api/payments/webhook</code>
              </p>
              <Input
                type="password"
                placeholder="APP_USR-..."
                value={mpToken}
                onChange={(e) => { setMpToken(e.target.value); markChanged() }}
              />
            </div>
          )}
        </section>

        {/* ─── Alertas de estoque ─── */}
        <section className="rounded-xl border border-border bg-background p-6 space-y-4">
          <h2 className="font-heading text-lg text-foreground">Alertas de estoque</h2>
          <div>
            <p className="mb-3 text-sm text-texto-suave">
              Endereços que receberão alertas quando lotes estiverem próximos do vencimento. Separe com vírgula.
            </p>
            <Input
              value={alertEmails}
              onChange={(e) => { setAlertEmails(e.target.value); markChanged() }}
              placeholder="admin@floraelis.com.br, gerente@floraelis.com.br"
            />
          </div>
        </section>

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
