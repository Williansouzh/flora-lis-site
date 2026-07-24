'use client'

import { useState } from 'react'
import useSWR from 'swr'
import {
  AlertTriangle,
  CreditCard,
  LoaderCircle,
  MessageCircle,
  QrCode,
  Settings,
  ShieldCheck,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/select'
import { formatCurrency } from '@/lib/utils/format'
import type { AdminAppSettings } from '@/types/settings'
import { adminFetch } from '@/lib/api/admin-fetch'

const fetcher = (url: string) => adminFetch(url).then((r) => r.json())

export function SettingsManager({ initial }: { initial: AdminAppSettings }) {
  const { data, mutate } = useSWR<{ settings: AdminAppSettings }>(
    '/api/admin/settings',
    fetcher,
    { fallbackData: { settings: initial } },
  )
  const settings = data?.settings ?? initial

  /*
   * Catálogo para o seletor do arranjo do dia. Só produtos ATIVOS: destacar
   * algo fora do ar deixaria a seção invisível no site sem explicação.
   */
  const { data: catalog } = useSWR<{ products: { id: string; name: string; stock: number }[] }>(
    '/api/products?onlyActive=true',
    fetcher,
  )
  const products = catalog?.products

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
  const [mpToken, setMpToken] = useState('')
  const [removeMpToken, setRemoveMpToken] = useState(false)
  const [mpOfflineFallback, setMpOfflineFallback] = useState(
    settings.mercadoPagoOfflineFallbackEnabled ?? false,
  )
  const [pixKey, setPixKey] = useState(settings.pixKey ?? '')
  const [pixReceiverName, setPixReceiverName] = useState(settings.pixReceiverName ?? '')
  const [pixCity, setPixCity] = useState(settings.pixCity ?? '')
  const [whatsappNumber, setWhatsappNumber] = useState(settings.whatsappNumber ?? '')
  const [dailyPick, setDailyPick] = useState(settings.dailyPickProductId ?? '')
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
      const res = await adminFetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          giftCardPrice,
          deliveryFee,
          alertEmails,
          paymentGateway,
          mercadoPagoOfflineFallbackEnabled: mpOfflineFallback,
          ...(mpToken.trim()
            ? { mercadoPagoAccessToken: mpToken.trim() }
            : removeMpToken
              ? { mercadoPagoAccessToken: '' }
              : {}),
          pixKey,
          pixReceiverName,
          pixCity,
          whatsappNumber,
          deliveryTimeCutoffHour,
          dailyPickProductId: dailyPick,
        }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error ?? 'Erro ao salvar configuração.')
      }
      await mutate()
      setMpToken('')
      setRemoveMpToken(false)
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

          <div>
            <Label htmlFor="daily-pick">Arranjo do dia</Label>
            <p className="mb-2 text-xs text-texto-suave">
              Destacado no topo do site com uma contagem regressiva até a hora
              de corte acima. Escolha manual: o rótulo promete curadoria, então
              nada é sorteado automaticamente. Sem produto escolhido, a seção
              não aparece.
            </p>
            <NativeSelect
              id="daily-pick"
              value={dailyPick}
              onChange={(e) => { setDailyPick(e.target.value); markChanged() }}
              className="max-w-md"
            >
              <option value="">Nenhum (ocultar a seção)</option>
              {(products ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {p.stock <= 0 ? ' — esgotado' : ''}
                </option>
              ))}
            </NativeSelect>
            {dailyPick && !products?.some((p) => p.id === dailyPick) && (
              <p className="mt-2 text-xs text-destructive">
                O produto selecionado não está mais ativo — a seção está oculta
                no site.
              </p>
            )}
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

        {/* ─── Chave Pix da loja ─── */}
        <section className="rounded-xl border border-border bg-background p-6 space-y-4">
          <div className="flex items-center gap-2">
            <QrCode className="size-5 text-bordo" />
            <h2 className="font-heading text-lg text-foreground">Sua chave Pix</h2>
          </div>
          <p className="text-sm text-texto-suave">
            O pagamento dos seus pedidos cai <strong>direto na sua conta</strong>.
            O código &ldquo;copia e cola&rdquo; do checkout é gerado com esta chave.
          </p>

          {!pixKey.trim() && (
            <div className="flex items-start gap-2 rounded-lg border border-dourado/50 bg-dourado/10 p-3 text-sm text-bordo">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <span>
                Sem a chave Pix, seus pedidos <strong>não geram código de pagamento</strong> —
                você precisará combinar o pagamento com o cliente pelo WhatsApp.
              </span>
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-3">
            <div className="md:col-span-3">
              <Label htmlFor="pix-key">Chave Pix</Label>
              <p className="mb-2 text-xs text-texto-suave">
                CPF/CNPJ, e-mail, telefone ou chave aleatória.
              </p>
              <Input
                id="pix-key"
                placeholder="seu@email.com.br ou 12.345.678/0001-90"
                value={pixKey}
                onChange={(e) => { setPixKey(e.target.value); markChanged() }}
                maxLength={77}
              />
            </div>
            <div className="md:col-span-2">
              <Label htmlFor="pix-receiver">Nome do favorecido</Label>
              <p className="mb-2 text-xs text-texto-suave">
                Como aparece no app do banco do cliente (máx. 25 caracteres).
              </p>
              <Input
                id="pix-receiver"
                placeholder="Floricultura Jardim Secreto"
                value={pixReceiverName}
                onChange={(e) => { setPixReceiverName(e.target.value); markChanged() }}
                maxLength={25}
              />
            </div>
            <div>
              <Label htmlFor="pix-city">Cidade</Label>
              <p className="mb-2 text-xs text-texto-suave">Máx. 15 caracteres.</p>
              <Input
                id="pix-city"
                placeholder="SAO PAULO"
                value={pixCity}
                onChange={(e) => { setPixCity(e.target.value); markChanged() }}
                maxLength={15}
              />
            </div>
          </div>
        </section>

        {/* ─── Pagamento ─── */}
        <section className="rounded-xl border border-border bg-background p-6 space-y-4">
          <div className="flex items-center gap-2">
            <CreditCard className="size-5 text-bordo" />
            <h2 className="font-heading text-lg text-foreground">
              Confirmação automática (opcional)
            </h2>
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
              {settings.mercadoPagoAccessTokenConfigured && !removeMpToken && (
                <p className="text-xs font-medium text-foreground">
                  Token armazenado com criptografia. Digite outro apenas para substituí-lo.
                </p>
              )}
              <Input
                type="password"
                placeholder={
                  settings.mercadoPagoAccessTokenConfigured && !removeMpToken
                    ? 'Token salvo — digite para substituir'
                    : 'APP_USR-...'
                }
                value={mpToken}
                onChange={(e) => {
                  setMpToken(e.target.value)
                  setRemoveMpToken(false)
                  markChanged()
                }}
              />
              {settings.mercadoPagoAccessTokenConfigured && (
                <button
                  type="button"
                  className="text-xs font-medium text-destructive underline underline-offset-4"
                  onClick={() => {
                    setMpToken('')
                    setRemoveMpToken((current) => !current)
                    markChanged()
                  }}
                >
                  {removeMpToken ? 'Manter token salvo' : 'Remover token salvo'}
                </button>
              )}
              {removeMpToken && (
                <p className="text-xs text-destructive">
                  O token será removido ao salvar.
                </p>
              )}
              <label className="flex items-start gap-3 border-t border-dourado/30 pt-3 text-sm text-foreground">
                <input
                  type="checkbox"
                  checked={mpOfflineFallback}
                  onChange={(event) => {
                    setMpOfflineFallback(event.target.checked)
                    markChanged()
                  }}
                  className="mt-0.5 size-4 accent-bordo"
                />
                <span>
                  <strong>Permitir Pix direto como contingência.</strong>{' '}
                  Se o Mercado Pago falhar, o pedido usará a chave Pix da loja
                  e exigirá confirmação manual. O cliente e o painel serão
                  avisados.
                </span>
              </label>
              {mpOfflineFallback && !pixKey.trim() && (
                <p role="alert" className="text-xs text-destructive">
                  Configure a chave Pix da loja para habilitar esta contingência.
                </p>
              )}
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
