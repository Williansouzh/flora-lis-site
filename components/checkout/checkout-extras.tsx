import { useEffect, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import type { FieldErrors, UseFormRegister } from 'react-hook-form'
import { interpolate, interpolateParts } from '@/lib/i18n/interpolate'
import type { CheckoutLabels } from '@/lib/i18n/checkout-labels'
import {
  Gift,
  LoaderCircle,
  Lock,
  MessageCircle,
  ShieldCheck,
  Tag,
  X,
} from 'lucide-react'
import { ButtonContent } from '@/components/ui/button-loader'
import type { ButtonLoaderStyle } from '@/types/loading'
import type { CheckoutFormValues } from '@/lib/validations/checkout'
import type { PickupPoint } from '@/types/pickup-point'
import { cn } from '@/lib/utils'
import { formatCurrency } from '@/lib/utils/format'
import { Button } from '@/components/ui/button'
import { FieldError } from '@/components/ui/field-error'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import type { GiftCardTemplate } from '@/types/gift-card'
import { GiftCard3DLazy } from '@/components/gift-card/gift-card-3d-lazy'
import type { GiftCardFace } from '@/components/gift-card/gift-card-3d'

export function CheckoutCouponSection({
  input,
  setInput,
  status,
  error,
  appliedCode,
  apply,
  remove,
  labels,
}: {
  input: string
  setInput: (value: string) => void
  status: 'idle' | 'loading' | 'applied' | 'error'
  error: string | null
  appliedCode: string | null
  apply: () => void | Promise<void>
  remove: () => void
  labels: CheckoutLabels
}) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-4">
      <legend className="font-serif text-xl text-vinho">
        {labels.coupon.legend}
      </legend>
      {status === 'applied' ? (
        <div className="flex items-center gap-2 rounded-xl border border-dourado/50 bg-dourado/10 px-4 py-3">
          <Tag className="size-4 shrink-0 text-dourado" />
          <span className="min-w-0 flex-1 text-sm font-medium text-foreground">
            {interpolateParts(labels.coupon.applied, {
              code: appliedCode ?? '',
            }).map((part, index) =>
              part.bold ? (
                <strong key={index}>{part.text}</strong>
              ) : (
                <span key={index}>{part.text}</span>
              ),
            )}
          </span>
          <button
            type="button"
            onClick={remove}
            aria-label={labels.coupon.remove}
            className="-mr-2 inline-flex size-10 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-dourado/15 hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        </div>
      ) : (
        <div className="flex items-stretch gap-2 sm:max-w-sm">
          <Input
            aria-label={labels.coupon.label}
            placeholder={labels.coupon.placeholder}
            value={input}
            onChange={(event) => setInput(event.target.value.toUpperCase())}
            className="min-w-0 flex-1 uppercase tracking-wider"
          />
          <Button
            type="button"
            variant="outline"
            onClick={() => void apply()}
            disabled={status === 'loading' || !input.trim()}
            className="h-auto min-h-[3.25rem] shrink-0 px-4"
          >
            {status === 'loading' ? (
              <LoaderCircle className="size-4 animate-spin" />
            ) : (
              'Aplicar'
            )}
          </Button>
        </div>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}
    </fieldset>
  )
}

/**
 * Uso do saldo da carteira no checkout.
 *
 * Só aparece para cliente logado e com saldo utilizável — mostrar "você tem
 * R$ 0,00" ou pedir login no meio do checkout é atrito puro. O texto diz
 * exatamente quanto entra neste pedido, porque o teto por pedido faz o valor
 * aplicado ser quase sempre menor que o saldo, e saldo que "some" sem
 * explicação vira reclamação.
 */
export function CheckoutCashbackSection({
  balance,
  usable,
  tierName,
  enabled,
  setEnabled,
  labels,
}: {
  balance: number
  usable: number
  tierName: string | null
  enabled: boolean
  setEnabled: (value: boolean) => void
  labels: CheckoutLabels
}) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-3">
      <legend className="font-serif text-xl text-vinho">
        {labels.wallet.legend}
      </legend>
      <label
        className={cn(
          'flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 transition-colors',
          enabled ? 'border-musgo/60 bg-musgo/10' : 'border-border bg-card',
        )}
      >
        <input
          type="checkbox"
          checked={enabled}
          onChange={(event) => setEnabled(event.target.checked)}
          className="mt-1 size-4 accent-[var(--vinho)]"
        />
        <span className="text-sm">
          <span className="font-medium text-foreground">
            Usar {formatCurrency(usable)} do meu saldo
          </span>
          <span className="mt-0.5 block text-xs text-texto-suave">
            Você tem {formatCurrency(balance)} disponível
            {usable < balance ? ' — este pedido aceita parte dele' : ''}.
            {tierName ? ` Nível ${tierName}.` : ''}
          </span>
        </span>
      </label>
    </fieldset>
  )
}

export function CheckoutGiftCardSection({
  enabled,
  price,
  message,
  recipient,
  sender = '',
  templates = [],
  stageAccent,
  templateId = '',
  face = 'front',
  onFaceChange,
  register,
  errors,
  labels,
}: {
  enabled: boolean
  price: number
  message: string
  recipient: string
  sender?: string
  /** Modelos ATIVOS da loja. Vazio = o cartão de sempre, só com texto. */
  templates?: GiftCardTemplate[]
  /** Cor do palco do cartão 3D. */
  stageAccent?: string
  templateId?: string
  /** Face do cartão 3D — o formulário vira o cartão quando o cliente digita. */
  face?: GiftCardFace
  onFaceChange?: (face: GiftCardFace) => void
  register: UseFormRegister<CheckoutFormValues>
  errors: FieldErrors<CheckoutFormValues>
  labels: CheckoutLabels
}) {
  const selected = templates.find((template) => template.id === templateId) ?? templates[0]
  const showBack = () => onFaceChange?.('back')
  const templateField = register('giftCard.templateId')

  const fields = (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <Label htmlFor="giftMessage">{labels.giftCard.message}</Label>
          <span className="checkout-tabular text-xs text-muted-foreground">
            {message.length}/300
          </span>
        </div>
        <Textarea
          id="giftMessage"
          rows={selected ? 5 : 3}
          maxLength={300}
          placeholder={labels.giftCard.messagePlaceholder}
          onFocus={showBack}
          {...register('giftCard.message')}
        />
        <FieldError message={errors.giftCard?.message?.message} />
        {!selected && (recipient.trim() || message.trim()) && (
          <p className="mt-1 rounded-lg bg-rosa-claro/40 px-3 py-2 text-sm italic text-foreground">
            {recipient.trim() && (
              <>
                {interpolate(labels.giftCard.preview, {
                  name: recipient.trim(),
                })}{' '}
              </>
            )}
            {message.trim()}
          </p>
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="giftTo">{labels.giftCard.to}</Label>
          <Input id="giftTo" onFocus={showBack} {...register('giftCard.to')} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="giftFrom">{labels.giftCard.from}</Label>
          <Input id="giftFrom" onFocus={showBack} {...register('giftCard.from')} />
        </div>
      </div>
    </div>
  )

  return (
    <fieldset className="flex min-w-0 flex-col gap-4">
      <legend className="font-serif text-xl text-vinho">
        {labels.giftCard.legend}
      </legend>
      <label
        className={cn(
          'flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors',
          enabled ? 'border-vinho bg-rosa-claro/40' : 'border-border',
        )}
      >
        <input
          type="checkbox"
          {...register('giftCardEnabled')}
          className="mt-1 size-4 shrink-0"
        />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2 font-medium text-foreground">
            <Gift className="size-4 shrink-0" /> {labels.giftCard.legend}
          </span>
          <span className="mt-0.5 block text-sm text-muted-foreground">
            {labels.giftCard.description}
          </span>
        </span>
        <span className="shrink-0 font-medium tabular-nums text-vinho">
          + {formatCurrency(price)}
        </span>
      </label>
      {enabled && !selected && (
        <div className="rounded-xl border border-border bg-rosa-claro/20 p-4">{fields}</div>
      )}
      {enabled && selected && (
        <div className="grid min-w-0 gap-6 overflow-x-clip rounded-xl border border-border bg-rosa-claro/20 p-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:p-5">
          <div className="min-w-0 md:order-2">
            <GiftCard3DLazy
              template={selected}
              to={recipient}
              message={message}
              from={sender}
              face={face}
              onFaceChange={(next) => onFaceChange?.(next)}
              labels={labels.giftCard}
              maxWidth={280}
              stageAccent={stageAccent}
            />
          </div>
          <div className="flex min-w-0 flex-col gap-5">
            {templates.length > 1 && (
              <fieldset className="flex min-w-0 flex-col gap-2.5">
                <legend className="mb-2.5 text-sm font-medium text-foreground">
                  {labels.giftCard.chooseTemplate}
                </legend>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {templates.map((template) => (
                    <label
                      key={template.id}
                      className="flex cursor-pointer flex-col gap-1.5 rounded-lg border-2 border-transparent bg-background p-1.5 text-xs text-foreground transition-colors has-[:checked]:border-vinho has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-vinho/40"
                    >
                      <input
                        type="radio"
                        value={template.id}
                        className="sr-only"
                        {...templateField}
                        onChange={(event) => {
                          void templateField.onChange(event)
                          onFaceChange?.('front')
                        }}
                      />
                      {/* eslint-disable-next-line @next/next/no-img-element -- foto enviada pela loja */}
                      <img
                        src={template.frontImage}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className="block w-full rounded-sm object-cover"
                        style={{ aspectRatio: `${template.widthMm} / ${template.heightMm}` }}
                      />
                      <span className="truncate px-0.5">{template.name}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            {fields}
          </div>
        </div>
      )}
    </fieldset>
  )
}

const emptySubscribe = () => () => {}

export function CheckoutActions({
  formId,
  loading,
  buttonLoaderStyle,
  labels,
}: {
  formId?: string
  loading: boolean
  /** Estilo de espera escolhido pela loja (Aparência → Carregamento). */
  buttonLoaderStyle?: ButtonLoaderStyle
  labels: CheckoutLabels
}) {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  )

  useEffect(() => {
    document.documentElement.dataset.buyBar = ''
    return () => {
      delete document.documentElement.dataset.buyBar
    }
  }, [])

  const mobileBar = (
    <div
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 p-4 backdrop-blur-sm lg:hidden"
      style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom))' }}
    >
      <SubmitButton
        formId={formId}
        loading={loading}
        buttonLoaderStyle={buttonLoaderStyle}
        labels={labels}
      />
    </div>
  )

  return (
    <>
      <div className="flex flex-col gap-4">
        <div className="hidden lg:block">
          <SubmitButton
            formId={formId}
            loading={loading}
            buttonLoaderStyle={buttonLoaderStyle}
            labels={labels}
          />
        </div>
        <TrustSignals labels={labels} />
      </div>
      {/* Portal no body: `.checkout-stagger` e `.route-transition` usam transform,
          que quebraria `position: fixed` se a barra ficasse dentro do form. */}
      {mounted ? createPortal(mobileBar, document.body) : mobileBar}
    </>
  )
}

function SubmitButton({
  formId,
  loading,
  buttonLoaderStyle,
  labels,
}: {
  formId?: string
  loading: boolean
  buttonLoaderStyle?: ButtonLoaderStyle
  labels: CheckoutLabels
}) {
  return (
    <button
      type="submit"
      form={formId}
      disabled={loading}
      style={{ '--fill': 'var(--vinho-escuro)' } as React.CSSProperties}
      className="btn-fill flex h-14 w-full items-center justify-center gap-2 rounded-lg bg-vinho px-8 text-base font-semibold tracking-[0.02em] text-primary-foreground transition-colors duration-500 ease-editorial disabled:opacity-60"
    >
      <ButtonContent
        loading={loading}
        style={buttonLoaderStyle}
        pendingLabel={labels.payment.generating}
      >
        {labels.payment.submit}
      </ButtonContent>
    </button>
  )
}

function TrustSignals({ labels }: { labels: CheckoutLabels }) {
  return (
    <ul className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-muted-foreground">
      <li className="flex items-center gap-1.5">
        <Lock className="size-3.5 shrink-0" strokeWidth={1.75} />
        {labels.payment.pix}
      </li>
      <li className="flex items-center gap-1.5">
        <ShieldCheck className="size-3.5 shrink-0" strokeWidth={1.75} />
        {labels.payment.noCard}
      </li>
      <li className="flex items-center gap-1.5">
        <MessageCircle className="size-3.5 shrink-0" strokeWidth={1.75} />
        {labels.payment.whatsapp}
      </li>
    </ul>
  )
}

export function PickupDetails({
  points,
  selectedId,
}: {
  points: PickupPoint[]
  selectedId?: string
}) {
  const point = points.find((candidate) => candidate.id === selectedId)
  if (!point) return null
  return (
    <div className="rounded-lg bg-creme/60 px-4 py-3 text-sm text-muted-foreground">
      <p className="font-medium text-foreground">{point.name}</p>
      <p>
        {point.street}, {point.number}
        {point.complement ? ` — ${point.complement}` : ''} ·{' '}
        {point.neighborhood}, {point.city}/{point.state}
      </p>
      {point.hours && <p className="mt-0.5">🕒 {point.hours}</p>}
    </div>
  )
}
