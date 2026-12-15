import type { FieldErrors, UseFormRegister } from 'react-hook-form'
import { PackageCheck, Store } from 'lucide-react'
import { interpolate } from '@/lib/i18n/interpolate'
import type { CheckoutLabels } from '@/lib/i18n/checkout-labels'
import type { CheckoutFormValues } from '@/lib/validations/checkout'
import { formatCurrency } from '@/lib/utils/format'
import { FieldError } from '@/components/ui/field-error'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { ShippingQuote } from '@/types/shipping'

/** Escolha vazia = entrega local da loja (a taxa por zona de sempre). */
export const LOCAL_CHOICE = ''
/** Frete a combinar: a cotação falhou e a loja escolheu seguir com a venda. */
export const FALLBACK_CHOICE = 'fallback'

export interface ShippingChoiceOption {
  id: string
  title: string
  detail: string
  /** Centavos; `0` aparece como "Grátis". */
  fee: number
  national: boolean
}

/**
 * Opções que o cliente vê para o CEP: a entrega local (só quando o CEP cai numa
 * zona da loja) e o que a cotação trouxe. Sem cotação utilizável, devolve vazio
 * e o checkout segue como antes, só com a taxa por zona.
 */
export function shippingChoiceOptions(
  quote: ShippingQuote | null,
  localZoneName: string | null,
  labels: CheckoutLabels,
  localFee: number,
): ShippingChoiceOption[] {
  if (!quote?.available) return []
  const options: ShippingChoiceOption[] = []
  const hasLocal = Boolean(localZoneName)
  if (hasLocal) {
    options.push({ id: LOCAL_CHOICE, title: labels.shipping.local, detail: localZoneName ?? '', fee: localFee, national: false })
  }
  for (const option of quote.options) {
    options.push({
      id: option.serviceId,
      title: interpolate(labels.shipping.carrier, { carrier: option.carrier, service: option.name }),
      detail: interpolate(labels.shipping.eta, { days: String(option.estimatedDays) }),
      fee: option.price,
      national: true,
    })
  }
  if (quote.options.length === 0 && quote.fallback) {
    options.push({
      id: FALLBACK_CHOICE,
      title: labels.shipping.arrange,
      detail: quote.fallback.message,
      fee: quote.fallback.mode === 'flat_rate' ? quote.fallback.fee : 0,
      national: false,
    })
  }
  // Só uma opção e é a local: não há o que escolher, o bloco nem aparece.
  return options.length === 1 && options[0]?.id === LOCAL_CHOICE ? [] : options
}

/**
 * Escolha do envio (entrega local x transportadora). O documento de quem recebe
 * só é pedido para transportadora, porque a etiqueta exige.
 */
export function CheckoutShippingOptions({
  options,
  loading,
  selected,
  onSelect,
  register,
  errors,
  labels,
}: {
  options: ShippingChoiceOption[]
  loading: boolean
  selected: string
  onSelect: (id: string) => void
  register: UseFormRegister<CheckoutFormValues>
  errors: FieldErrors<CheckoutFormValues>
  labels: CheckoutLabels
}) {
  if (loading) {
    return (
      <p role="status" aria-live="polite" className="flex min-h-[4.5rem] items-center text-sm text-texto-suave">
        {labels.shipping.quoting}
      </p>
    )
  }
  if (options.length === 0) return null

  const chosen = options.find((option) => option.id === selected)
  return (
    <fieldset className="flex min-w-0 flex-col gap-3">
      <legend className="font-serif text-xl text-vinho">{labels.shipping.legend}</legend>
      <div className="grid gap-2">
        {options.map((option) => (
          <label
            key={option.id || 'local'}
            className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors focus-within:ring-2 focus-within:ring-ring/40 sm:p-4 ${
              option.id === selected ? 'border-vinho bg-rosa-claro/40' : 'border-border'
            }`}
          >
            <input
              type="radio"
              name="shipping-option"
              checked={option.id === selected}
              onChange={() => onSelect(option.id)}
              className="mt-0.5 size-5 shrink-0 accent-vinho"
            />
            <span className="min-w-0 flex-1">
              <span className="flex items-start gap-2 break-words font-medium text-foreground">
                {option.national ? (
                  <PackageCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
                ) : (
                  <Store className="mt-0.5 size-4 shrink-0" aria-hidden />
                )}
                <span className="min-w-0 break-words">{option.title}</span>
              </span>
              {option.detail && <span className="mt-0.5 block break-words text-sm text-muted-foreground">{option.detail}</span>}
            </span>
            <span className="shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums text-foreground">
              {option.fee > 0 ? formatCurrency(option.fee) : labels.shipping.free}
            </span>
          </label>
        ))}
      </div>

      {chosen?.national && (
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor="shippingDocument">{labels.shipping.document}</Label>
          <Input
            id="shippingDocument"
            inputMode="numeric"
            autoComplete="off"
            enterKeyHint="next"
            aria-describedby="shippingDocumentHelp"
            placeholder={labels.shipping.documentPlaceholder}
            {...register('shipping.document')}
            aria-invalid={!!errors.shipping?.document}
          />
          <p id="shippingDocumentHelp" className="text-xs text-texto-suave">{labels.shipping.documentHelp}</p>
          <FieldError message={errors.shipping?.document?.message} />
        </div>
      )}
    </fieldset>
  )
}
