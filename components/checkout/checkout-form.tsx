'use client'

import { useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  Gift,
  HelpCircle,
  Lock,
  MapPin,
  MessageCircle,
  LoaderCircle,
  Search,
  ShieldCheck,
  Store,
  Tag,
  X,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { checkoutSchema, type CheckoutFormValues } from '@/lib/validations/checkout'
import { useCartStore, selectSubtotal } from '@/store/cart-store'
import { useCheckoutUiStore } from '@/store/checkout-ui-store'
import { BRAZILIAN_STATES } from '@/lib/constants'
import { formatCurrency } from '@/lib/utils/format'
import type { PickupPoint } from '@/types/pickup-point'
import { DELIVERY_TIME_WINDOW_LABELS, type DeliveryTimeWindow } from '@/types/order'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { NativeSelect } from '@/components/ui/select'
import { FieldError } from '@/components/ui/field-error'
import { useCepLookup } from './hooks/use-cep-lookup'
import { useCoupon } from './hooks/use-coupon'

export function CheckoutForm({
  pickupPoints,
  giftCardPrice,
  deliveryFee: initialDeliveryFee,
  deliveryTimeCutoffHour = 16,
}: {
  pickupPoints: PickupPoint[]
  giftCardPrice: number
  deliveryFee: number
  deliveryTimeCutoffHour?: number
}) {
  const router = useRouter()
  const items = useCartStore((s) => s.items)
  const subtotal = useCartStore(selectSubtotal)
  const setGiftCardEnabled = useCheckoutUiStore((s) => s.setGiftCardEnabled)
  const setGiftCardPrice = useCheckoutUiStore((s) => s.setGiftCardPrice)
  const setDeliveryFee = useCheckoutUiStore((s) => s.setDeliveryFee)

  useEffect(() => {
    setGiftCardPrice(giftCardPrice)
  }, [giftCardPrice, setGiftCardPrice])

  const hasPickup = pickupPoints.length > 0

  const {
    register,
    handleSubmit,
    control,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CheckoutFormValues>({
    resolver: zodResolver(checkoutSchema),
    // Endereço e cartão são campos condicionais. Valores vazios de controles
    // já desmontados não podem continuar participando da validação.
    shouldUnregister: true,
    defaultValues: {
      deliveryMethod: 'entrega',
      address: { state: 'SP' },
      giftCardEnabled: false,
      giftCard: { message: '', from: '', to: '' },
      deliveryTimeWindow: null,
    },
  })

  // `useWatch` (e não `watch`): assinatura declarativa, compatível com o
  // React Compiler — `watch` muta o retorno e faz o compilador pular o
  // componente inteiro.
  const deliveryMethod = useWatch({ control, name: 'deliveryMethod' })
  const giftCardEnabled = useWatch({ control, name: 'giftCardEnabled' })
  const pickupPointId = useWatch({ control, name: 'pickupPointId' })
  const giftMessage = useWatch({ control, name: 'giftCard.message' }) ?? ''
  const giftTo = useWatch({ control, name: 'giftCard.to' }) ?? ''
  const isPickup = deliveryMethod === 'retirada'

  useEffect(() => {
    setGiftCardEnabled(!!giftCardEnabled)
  }, [giftCardEnabled, setGiftCardEnabled])

  // CEP (auto-fill + cotação de frete por zona) — ver hooks/use-cep-lookup.
  const { cepLoading, cepError, zoneQuote, lookupCep } = useCepLookup(setValue)

  useEffect(() => {
    setDeliveryFee(isPickup ? 0 : (zoneQuote?.fee ?? initialDeliveryFee))
  }, [isPickup, initialDeliveryFee, zoneQuote, setDeliveryFee])

  // Min delivery date: today if before cutoff, tomorrow otherwise
  const minDeliveryDate = (() => {
    const now = new Date()
    const d = new Date(now)
    if (now.getHours() >= deliveryTimeCutoffHour) d.setDate(d.getDate() + 1)
    return d.toISOString().split('T')[0]
  })()

  // Cupom — ver hooks/use-coupon (publica o desconto no store da UI).
  const {
    couponInput,
    setCouponInput,
    couponStatus,
    couponError,
    appliedCode,
    applyCoupon,
    removeCoupon,
  } = useCoupon(subtotal)
  const checkoutIdempotencyKey = useRef<string | null>(null)

  async function onSubmit(values: CheckoutFormValues) {
    if (items.length === 0) {
      setError('root', { message: 'Seu carrinho está vazio.' })
      return
    }

    checkoutIdempotencyKey.current ??= crypto.randomUUID()
    const payload = {
      ...values,
      idempotencyKey: checkoutIdempotencyKey.current,
      items: items.map((item) => ({
        productId: item.productId,
        name: item.name,
        variantLabel: item.variantLabel,
        unitPrice: item.unitPrice,
        quantity: item.quantity,
      })),
      couponCode: appliedCode ?? undefined,
    }

    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok) {
        // Uma resposta 4xx prova que o servidor não aceitou a tentativa; uma
        // falha 5xx é ambígua e conserva a chave para o retry não duplicar.
        if (res.status < 500) checkoutIdempotencyKey.current = null
        setError('root', {
          message: data.error ?? 'Não foi possível concluir o pedido.',
        })
        return
      }
      const token = encodeURIComponent(data.order.accessToken ?? '')
      router.push(`/checkout/sucesso/${data.order.id}?token=${token}`)
    } catch {
      setError('root', { message: 'Erro de conexão. Tente novamente.' })
    }
  }

  const TIME_WINDOWS = Object.entries(DELIVERY_TIME_WINDOW_LABELS) as [DeliveryTimeWindow, string][]

  return (
    <form
      // Composto no evento (e não no render): `onSubmit` lê refs, e o React
      // Compiler só aceita isso em código que comprovadamente roda em evento.
      onSubmit={(e) => void handleSubmit(onSubmit)(e)}
      className="checkout-stagger flex flex-col gap-8"
      noValidate
    >
      <fieldset className="flex flex-col gap-4">
        <legend className="font-serif text-xl text-vinho">Seus dados</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="customerName">Nome completo</Label>
            <Input id="customerName" {...register('customerName')} aria-invalid={!!errors.customerName} />
            <FieldError message={errors.customerName?.message} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="customerPhone">WhatsApp / Telefone</Label>
            <Input id="customerPhone" placeholder="(11) 99999-9999" {...register('customerPhone')} aria-invalid={!!errors.customerPhone} />
            <FieldError message={errors.customerPhone?.message} />
          </div>
        </div>
        <div className="flex flex-col gap-1.5 sm:max-w-sm">
          <span className="flex items-center gap-1.5">
            <Label htmlFor="customerEmail">E-mail (opcional)</Label>
            {/* Tooltip nativo: por que pedir o e-mail. `group` para revelar no
                hover/foco sem JS. */}
            <span className="group relative inline-flex">
              <HelpCircle
                className="size-3.5 cursor-help text-texto-suave"
                strokeWidth={1.5}
                tabIndex={0}
                aria-label="Para que serve o e-mail"
              />
              <span
                role="tooltip"
                className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 w-56 -translate-x-1/2 rounded-lg bg-tinta px-3 py-2 text-xs normal-case tracking-normal text-creme opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"
              >
                Enviamos a confirmação e o acompanhamento do pedido por e-mail.
                Sem e-mail, você acompanha pelo WhatsApp.
              </span>
            </span>
          </span>
          <Input id="customerEmail" type="email" placeholder="seu@email.com" {...register('customerEmail')} aria-invalid={!!errors.customerEmail} />
          <FieldError message={errors.customerEmail?.message} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 sm:max-w-sm">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="deliveryDate">Data desejada</Label>
            <Input id="deliveryDate" type="date" min={minDeliveryDate} {...register('deliveryDate')} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="deliveryTimeWindow">Horário de entrega</Label>
            <NativeSelect
              id="deliveryTimeWindow"
              aria-invalid={!!errors.deliveryTimeWindow}
              {...register('deliveryTimeWindow', {
                setValueAs: (value) => (value === '' ? null : value),
              })}
            >
              <option value="">Qualquer horário</option>
              {TIME_WINDOWS.map(([val, label]) => (
                <option key={val} value={val}>{label}</option>
              ))}
            </NativeSelect>
            <FieldError message={errors.deliveryTimeWindow?.message} />
          </div>
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-4">
        <legend className="font-serif text-xl text-vinho">Como você prefere receber?</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <label
            className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${
              !isPickup ? 'border-vinho bg-rosa-claro/40' : 'border-border'
            }`}
          >
            <input type="radio" value="entrega" {...register('deliveryMethod')} className="mt-1" />
            <span>
              <span className="flex items-center gap-2 font-medium text-foreground">
                <MapPin className="size-4" /> Entrega no endereço
              </span>
              <span className="mt-0.5 block text-sm text-muted-foreground">
                {(zoneQuote?.fee ?? initialDeliveryFee) > 0 ? (
                  <>Taxa de entrega: {formatCurrency(zoneQuote?.fee ?? initialDeliveryFee)}</>
                ) : (
                  // Badge de frete grátis — verde do token `musgo`, não hex fixo.
                  <span className="inline-flex items-center gap-1 rounded-md bg-musgo/12 px-2 py-0.5 text-xs font-medium text-musgo">
                    Frete grátis
                  </span>
                )}
              </span>
            </span>
          </label>
          <label
            className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${
              isPickup ? 'border-vinho bg-rosa-claro/40' : 'border-border'
            } ${!hasPickup ? 'pointer-events-none opacity-50' : ''}`}
          >
            <input type="radio" value="retirada" disabled={!hasPickup} {...register('deliveryMethod')} className="mt-1" />
            <span>
              <span className="flex items-center gap-2 font-medium text-foreground">
                <Store className="size-4" /> Retirar em um ponto
              </span>
              <span className="mt-0.5 block text-sm text-muted-foreground">
                {hasPickup ? 'Sem custo de entrega.' : 'Indisponível no momento.'}
              </span>
            </span>
          </label>
        </div>
      </fieldset>

      {isPickup ? (
        <fieldset className="flex flex-col gap-4">
          <legend className="font-serif text-xl text-vinho">Ponto de retirada</legend>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="pickupPointId">Escolha o local</Label>
            <NativeSelect id="pickupPointId" defaultValue="" {...register('pickupPointId')}>
              <option value="" disabled>
                Selecione um ponto…
              </option>
              {pickupPoints.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — {p.neighborhood}, {p.city}
                </option>
              ))}
            </NativeSelect>
            <FieldError message={errors.pickupPointId?.message} />
          </div>
          <PickupDetails points={pickupPoints} selectedId={pickupPointId} />
        </fieldset>
      ) : (
        <fieldset className="flex flex-col gap-4">
          <legend className="font-serif text-xl text-vinho">Endereço de entrega</legend>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="recipientName">Quem vai receber</Label>
            <Input id="recipientName" {...register('address.recipientName')} aria-invalid={!!errors.address?.recipientName} />
            <FieldError message={errors.address?.recipientName?.message} />
          </div>

          {/* CEP com auto-fill */}
          <div className="grid gap-4 sm:grid-cols-6">
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <Label htmlFor="zipCode">CEP</Label>
              <div className="relative">
                {(() => {
                  // O lookup fica FORA das options do register: lookupCep lê
                  // ref, e o React Compiler só aceita isso num handler que
                  // comprovadamente roda em evento (prop JSX). O onBlur do
                  // RHF continua sendo chamado primeiro.
                  const zipCodeField = register('address.zipCode')
                  return (
                    <Input
                      id="zipCode"
                      placeholder="00000-000"
                      {...zipCodeField}
                      onBlur={(e) => {
                        void zipCodeField.onBlur(e)
                        void lookupCep(e.currentTarget.value)
                      }}
                      aria-invalid={!!errors.address?.zipCode}
                    />
                  )
                })()}
                {cepLoading && (
                  <Search className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 animate-pulse text-texto-suave" />
                )}
              </div>
              {cepError && <p className="text-xs text-destructive">{cepError}</p>}
              {zoneQuote?.zoneName && (
                <p className="text-xs text-texto-suave">
                  Frete para {zoneQuote.zoneName}:{' '}
                  <strong>
                    {zoneQuote.fee === 0 ? 'grátis' : formatCurrency(zoneQuote.fee)}
                  </strong>
                </p>
              )}
              <FieldError message={errors.address?.zipCode?.message} />
            </div>
            <div className="flex flex-col gap-1.5 sm:col-span-3">
              <Label htmlFor="street">Rua / Logradouro</Label>
              <Input id="street" {...register('address.street')} aria-invalid={!!errors.address?.street} />
              <FieldError message={errors.address?.street?.message} />
            </div>
            <div className="flex flex-col gap-1.5 sm:col-span-1">
              <Label htmlFor="number">Número</Label>
              <Input id="number" {...register('address.number')} aria-invalid={!!errors.address?.number} />
              <FieldError message={errors.address?.number?.message} />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="complement">Complemento (opcional)</Label>
              <Input id="complement" {...register('address.complement')} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="neighborhood">Bairro</Label>
              <Input id="neighborhood" {...register('address.neighborhood')} aria-invalid={!!errors.address?.neighborhood} />
              <FieldError message={errors.address?.neighborhood?.message} />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-6">
            <div className="flex flex-col gap-1.5 sm:col-span-4">
              <Label htmlFor="city">Cidade</Label>
              <Input id="city" {...register('address.city')} aria-invalid={!!errors.address?.city} />
              <FieldError message={errors.address?.city?.message} />
            </div>
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <Label htmlFor="state">UF</Label>
              <NativeSelect id="state" {...register('address.state')}>
                {BRAZILIAN_STATES.map((uf) => (
                  <option key={uf} value={uf}>{uf}</option>
                ))}
              </NativeSelect>
              <FieldError message={errors.address?.state?.message} />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="deliveryNotes">Observações para entrega (opcional)</Label>
            <Textarea id="deliveryNotes" rows={3} placeholder="Ponto de referência, horário, etc." {...register('address.deliveryNotes')} />
          </div>
        </fieldset>
      )}

      <fieldset className="flex flex-col gap-4">
        <legend className="font-serif text-xl text-vinho">Cupom de desconto</legend>
        {couponStatus === 'applied' ? (
          <div className="flex items-center gap-2 rounded-xl border border-dourado/50 bg-dourado/10 px-4 py-3">
            <Tag className="size-4 text-dourado shrink-0" />
            <span className="flex-1 text-sm font-medium text-foreground">
              Cupom <strong>{appliedCode}</strong> aplicado!
            </span>
            <button type="button" onClick={removeCoupon} className="text-muted-foreground hover:text-foreground">
              <X className="size-4" />
            </button>
          </div>
        ) : (
          <div className="flex gap-2 sm:max-w-sm">
            <Input
              placeholder="CÓDIGO DO CUPOM"
              value={couponInput}
              onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
              className="uppercase tracking-wider"
            />
            <Button
              type="button"
              variant="outline"
              onClick={applyCoupon}
              disabled={couponStatus === 'loading' || !couponInput.trim()}
            >
              {couponStatus === 'loading' ? <LoaderCircle className="size-4 animate-spin" /> : 'Aplicar'}
            </Button>
          </div>
        )}
        {couponError && (
          <p className="text-sm text-destructive">{couponError}</p>
        )}
      </fieldset>

      <fieldset className="flex flex-col gap-4">
        <legend className="font-serif text-xl text-vinho">Cartão com mensagem</legend>
        {/* Mesmo tratamento visual dos cards de entrega/retirada acima — a
            escolha "incluir cartão" tem o mesmo peso que a de método de envio,
            então merece o mesmo destaque, não uma linha de checkbox solta. */}
        <label
          className={cn(
            'flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors',
            giftCardEnabled ? 'border-vinho bg-rosa-claro/40' : 'border-border',
          )}
        >
          <input type="checkbox" {...register('giftCardEnabled')} className="mt-1 size-4" />
          <span className="flex-1">
            <span className="flex items-center gap-2 font-medium text-foreground">
              <Gift className="size-4" /> Cartão com mensagem
            </span>
            <span className="mt-0.5 block text-sm text-muted-foreground">
              Uma mensagem escrita à mão, entregue junto com o arranjo.
            </span>
          </span>
          <span className="shrink-0 font-medium text-vinho">
            + {formatCurrency(giftCardPrice)}
          </span>
        </label>
        {giftCardEnabled && (
          <div className="flex flex-col gap-4 rounded-xl border border-border bg-rosa-claro/20 p-4">
            <div className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <Label htmlFor="giftMessage">Mensagem</Label>
                <span className="checkout-tabular text-xs text-muted-foreground">
                  {giftMessage.length}/300
                </span>
              </div>
              <Textarea id="giftMessage" rows={3} maxLength={300} placeholder="Escreva uma mensagem carinhosa…" {...register('giftCard.message')} />
              <FieldError message={errors.giftCard?.message?.message} />
              {/* Prévia: o que vai realmente no cartão, derivado do que a
                  pessoa já digitou — nada inventado, só reflete o formulário. */}
              {(giftTo.trim() || giftMessage.trim()) && (
                <p className="mt-1 rounded-lg bg-rosa-claro/40 px-3 py-2 text-sm italic text-foreground">
                  {giftTo.trim() && <>Para: {giftTo.trim()}. </>}
                  {giftMessage.trim()}
                </p>
              )}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="giftFrom">De (opcional)</Label>
                <Input id="giftFrom" {...register('giftCard.from')} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="giftTo">Para (opcional)</Label>
                <Input id="giftTo" {...register('giftCard.to')} />
              </div>
            </div>
          </div>
        )}
      </fieldset>

      {errors.root && (
        <p role="alert" className="rounded-md bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {errors.root.message}
        </p>
      )}

      {/*
        Botão principal. Usa `.btn-fill` (o preenchimento sobe de baixo no
        hover) — a mesma interação do resto do site, respeitando o tema da
        loja, em vez de um gradiente próprio. 56px de altura, peso maior.
        No desktop fica no fluxo; no mobile, uma cópia FIXA no rodapé o mantém
        sempre ao alcance (`safe-area-inset-bottom` respeita o notch/gesto).
      */}
      <div className="hidden flex-col gap-4 lg:flex">
        <SubmitButton loading={isSubmitting} />
        <TrustSignals />
      </div>

      <div
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 p-4 backdrop-blur-sm lg:hidden"
        style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom))' }}
      >
        <SubmitButton loading={isSubmitting} />
      </div>
    </form>
  )
}

/** Chamada de finalização, reusada no fluxo (desktop) e no rodapé fixo (mobile). */
function SubmitButton({ loading }: { loading: boolean }) {
  return (
    <button
      type="submit"
      disabled={loading}
      style={{ '--fill': 'var(--vinho-escuro)' } as React.CSSProperties}
      className="btn-fill flex h-14 w-full items-center justify-center gap-2 rounded-lg bg-vinho px-8 text-base font-semibold tracking-[0.02em] text-primary-foreground transition-colors duration-500 ease-editorial disabled:opacity-60"
    >
      {loading && <LoaderCircle className="size-4 animate-spin" />}
      Revisar e gerar Pix
    </button>
  )
}

/**
 * Selos de confiança sob o CTA — só no desktop, em fluxo (o rodapé fixo do
 * mobile já disputa altura com o teclado virtual, então não ganha estas
 * linhas). Cada frase é uma garantia REAL do fluxo: nunca se pede cartão
 * (é Pix), e a confirmação é sempre por WhatsApp — nada de "garantia de
 * entrega" ou promessa que o código não sustenta.
 */
function TrustSignals() {
  return (
    <ul className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-muted-foreground">
      <li className="flex items-center gap-1.5">
        <Lock className="size-3.5 shrink-0" strokeWidth={1.75} />
        Pagamento via Pix
      </li>
      <li className="flex items-center gap-1.5">
        <ShieldCheck className="size-3.5 shrink-0" strokeWidth={1.75} />
        Nenhum cartão é solicitado
      </li>
      <li className="flex items-center gap-1.5">
        <MessageCircle className="size-3.5 shrink-0" strokeWidth={1.75} />
        Confirmação pelo WhatsApp
      </li>
    </ul>
  )
}

function PickupDetails({
  points,
  selectedId,
}: {
  points: PickupPoint[]
  selectedId?: string
}) {
  const point = points.find((p) => p.id === selectedId)
  if (!point) return null
  return (
    <div className="rounded-lg bg-creme/60 px-4 py-3 text-sm text-muted-foreground">
      <p className="font-medium text-foreground">{point.name}</p>
      <p>
        {point.street}, {point.number}
        {point.complement ? ` — ${point.complement}` : ''} · {point.neighborhood}, {point.city}/{point.state}
      </p>
      {point.hours && <p className="mt-0.5">🕒 {point.hours}</p>}
    </div>
  )
}
