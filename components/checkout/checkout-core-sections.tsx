import type { ReactNode } from 'react'
import type { FieldErrors, UseFormRegister } from 'react-hook-form'
import { interpolate } from '@/lib/i18n/interpolate'
import type { CheckoutLabels } from '@/lib/i18n/checkout-labels'
import { HelpCircle, MapPin, Search, Store } from 'lucide-react'
import type { CheckoutFormValues } from '@/lib/validations/checkout'
import { BRAZILIAN_STATES } from '@/lib/constants'
import { formatCurrency } from '@/lib/utils/format'
import { DELIVERY_TIME_WINDOWS, type DeliveryTimeWindow } from '@/types/order'
import type { Labels } from '@/lib/i18n/server-labels'
import type { PickupPoint } from '@/types/pickup-point'
import { FieldError } from '@/components/ui/field-error'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import type { ZoneQuote } from './hooks/use-cep-lookup'
import { PickupDetails } from './checkout-extras'

interface FormSectionProps {
  register: UseFormRegister<CheckoutFormValues>
  errors: FieldErrors<CheckoutFormValues>
}

/**
 * Rótulos das janelas de entrega, resolvidos no SERVIDOR e descidos até aqui.
 * O formulário vive em árvore client (react-hook-form), e um hook de i18n
 * aqui arrastaria o runtime ICU ao bundle de toda vitrine — ver
 * `lib/i18n/server-labels`.
 */
export type DeliveryWindowLabels = Labels<DeliveryTimeWindow>

export function CheckoutCustomerSection({
  register,
  errors,
  minDeliveryDate,
  deliveryWindowLabels,
  labels,
}: FormSectionProps & {
  minDeliveryDate: string
  deliveryWindowLabels: DeliveryWindowLabels
  labels: CheckoutLabels
}) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-4">
      <legend className="font-serif text-xl text-vinho">
        {labels.customer.legend}
      </legend>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor="customerName">{labels.customer.name}</Label>
          <Input
            id="customerName"
            autoComplete="name"
            {...register('customerName')}
            aria-invalid={!!errors.customerName}
          />
          <FieldError message={errors.customerName?.message} />
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor="customerPhone">{labels.customer.phone}</Label>
          <Input
            id="customerPhone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder={labels.customer.phonePlaceholder}
            {...register('customerPhone')}
            aria-invalid={!!errors.customerPhone}
          />
          <FieldError message={errors.customerPhone?.message} />
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-1.5 sm:max-w-sm">
        <span className="flex items-center gap-1.5">
          <Label htmlFor="customerEmail">{labels.customer.email}</Label>
          <span className="group relative inline-flex">
            <span
              tabIndex={0}
              role="img"
              aria-label={labels.customer.emailHelp}
              className="-m-3 inline-flex size-11 cursor-help items-center justify-center rounded-full"
            >
              <HelpCircle
                className="size-4 text-texto-suave"
                strokeWidth={1.5}
                aria-hidden
              />
            </span>
            <span
              role="tooltip"
              className="pointer-events-none absolute bottom-full left-0 z-10 mb-2 w-56 max-w-[calc(100vw-2rem)] rounded-lg bg-tinta px-3 py-2 text-xs normal-case tracking-normal text-creme opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 sm:left-1/2 sm:-translate-x-1/2"
            >
              {labels.customer.emailTooltip}
            </span>
          </span>
        </span>
        <Input
          id="customerEmail"
          type="email"
          autoComplete="email"
          placeholder={labels.customer.emailPlaceholder}
          {...register('customerEmail')}
          aria-invalid={!!errors.customerEmail}
        />
        <FieldError message={errors.customerEmail?.message} />
      </div>
      <div className="grid gap-4 sm:max-w-md sm:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor="deliveryDate">{labels.customer.date}</Label>
          <Input
            id="deliveryDate"
            type="date"
            autoComplete="off"
            min={minDeliveryDate}
            {...register('deliveryDate')}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor="deliveryTimeWindow">{labels.customer.window}</Label>
          <NativeSelect
            id="deliveryTimeWindow"
            aria-invalid={!!errors.deliveryTimeWindow}
            {...register('deliveryTimeWindow', {
              setValueAs: (value) => (value === '' ? null : value),
            })}
          >
            <option value="">{labels.customer.anyWindow}</option>
            {DELIVERY_TIME_WINDOWS.map((value) => (
              <option key={value} value={value}>
                {deliveryWindowLabels[value]}
              </option>
            ))}
          </NativeSelect>
          <FieldError message={errors.deliveryTimeWindow?.message} />
        </div>
      </div>
    </fieldset>
  )
}

export function CheckoutFulfillmentSection({
  register,
  errors,
  pickupPoints,
  selectedPickupId,
  isPickup,
  initialDeliveryFee,
  zoneQuote,
  cepLoading,
  cepError,
  lookupCep,
  labels,
  shippingSlot,
}: FormSectionProps & {
  /** Escolha do frete nacional (Melhor Envio), logo abaixo do endereço. Ausente = só a entrega local. */
  shippingSlot?: ReactNode
  pickupPoints: PickupPoint[]
  selectedPickupId?: string
  isPickup: boolean
  initialDeliveryFee: number
  zoneQuote: ZoneQuote | null
  cepLoading: boolean
  cepError: string | null
  lookupCep: (raw: string) => void | Promise<void>
  labels: CheckoutLabels
}) {
  const hasPickup = pickupPoints.length > 0
  const effectiveDeliveryFee = zoneQuote?.fee ?? initialDeliveryFee

  return (
    <>
      <fieldset className="flex min-w-0 flex-col gap-4">
        <legend className="font-serif text-xl text-vinho">
          {labels.fulfillment.legend}
        </legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <label
            className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${
              !isPickup ? 'border-vinho bg-rosa-claro/40' : 'border-border'
            }`}
          >
            <input
              type="radio"
              value="entrega"
              {...register('deliveryMethod')}
              className="mt-0.5 size-5 shrink-0 accent-vinho"
            />
            <span>
              <span className="flex items-center gap-2 font-medium text-foreground">
                <MapPin className="size-4" /> {labels.fulfillment.delivery}
              </span>
              <span className="mt-0.5 block text-sm text-muted-foreground">
                {effectiveDeliveryFee > 0 ? (
                  <>
                    {interpolate(labels.fulfillment.deliveryFee, {
                      fee: formatCurrency(effectiveDeliveryFee),
                    })}
                  </>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-md bg-musgo/12 px-2 py-0.5 text-xs font-medium text-musgo">
                    {labels.fulfillment.freeDelivery}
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
            <input
              type="radio"
              value="retirada"
              disabled={!hasPickup}
              {...register('deliveryMethod')}
              className="mt-0.5 size-5 shrink-0 accent-vinho"
            />
            <span>
              <span className="flex items-center gap-2 font-medium text-foreground">
                <Store className="size-4" /> {labels.fulfillment.pickup}
              </span>
              <span className="mt-0.5 block text-sm text-muted-foreground">
                {hasPickup
                  ? labels.fulfillment.pickupFree
                  : labels.fulfillment.pickupUnavailable}
              </span>
            </span>
          </label>
        </div>
      </fieldset>

      {isPickup ? (
        <fieldset className="flex min-w-0 flex-col gap-4">
          <legend className="font-serif text-xl text-vinho">
            {labels.fulfillment.pickupLegend}
          </legend>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="pickupPointId">
              {labels.fulfillment.pickupChoose}
            </Label>
            <NativeSelect
              id="pickupPointId"
              defaultValue=""
              {...register('pickupPointId')}
            >
              <option value="" disabled>
                {labels.fulfillment.pickupPlaceholder}
              </option>
              {pickupPoints.map((point) => (
                <option key={point.id} value={point.id}>
                  {point.name} — {point.neighborhood}, {point.city}
                </option>
              ))}
            </NativeSelect>
            <FieldError message={errors.pickupPointId?.message} />
          </div>
          <PickupDetails points={pickupPoints} selectedId={selectedPickupId} />
        </fieldset>
      ) : (
        <>
          <CheckoutAddressSection
            register={register}
            errors={errors}
            zoneQuote={zoneQuote}
            cepLoading={cepLoading}
            cepError={cepError}
            lookupCep={lookupCep}
            labels={labels}
          />
          {shippingSlot}
        </>
      )}
    </>
  )
}

function CheckoutAddressSection({
  register,
  errors,
  zoneQuote,
  cepLoading,
  cepError,
  lookupCep,
  labels,
}: FormSectionProps & {
  zoneQuote: ZoneQuote | null
  cepLoading: boolean
  cepError: string | null
  lookupCep: (raw: string) => void | Promise<void>
  labels: CheckoutLabels
}) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-4">
      <legend className="font-serif text-xl text-vinho">
        {labels.address.legend}
      </legend>
      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor="recipientName">{labels.address.recipient}</Label>
        <Input
          id="recipientName"
          autoComplete="name"
          {...register('address.recipientName')}
          aria-invalid={!!errors.address?.recipientName}
        />
        <FieldError message={errors.address?.recipientName?.message} />
      </div>
      <div className="grid gap-4 sm:grid-cols-6">
        <div className="flex min-w-0 flex-col gap-1.5 sm:col-span-2">
          <Label htmlFor="zipCode">CEP</Label>
          <div className="relative">
            {(() => {
              const zipCodeField = register('address.zipCode')
              return (
                <Input
                  id="zipCode"
                  inputMode="numeric"
                  autoComplete="postal-code"
                  placeholder={labels.address.zipPlaceholder}
                  {...zipCodeField}
                  onChange={(event) => {
                    void zipCodeField.onChange(event)
                    const digits = event.currentTarget.value.replace(/\D/g, '')
                    if (digits.length === 8) void lookupCep(digits)
                  }}
                  onBlur={(event) => {
                    void zipCodeField.onBlur(event)
                    void lookupCep(event.currentTarget.value)
                  }}
                  aria-invalid={!!errors.address?.zipCode}
                />
              )
            })()}
            {cepLoading && (
              <Search
                aria-label={labels.address.zipLoading}
                className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 animate-pulse text-texto-suave"
              />
            )}
          </div>
          {cepError && <p role="alert" className="text-xs text-destructive">{cepError}</p>}
          {zoneQuote?.zoneName && (
            <p className="text-xs text-texto-suave" role="status">
              Frete para {zoneQuote.zoneName}:{' '}
              <strong>
                {zoneQuote.fee === 0 ? 'grátis' : formatCurrency(zoneQuote.fee)}
              </strong>
            </p>
          )}
          <FieldError message={errors.address?.zipCode?.message} />
        </div>
        <div className="flex min-w-0 flex-col gap-1.5 sm:col-span-3">
          <Label htmlFor="street">{labels.address.street}</Label>
          <Input
            id="street"
            autoComplete="address-line1"
            {...register('address.street')}
            aria-invalid={!!errors.address?.street}
          />
          <FieldError message={errors.address?.street?.message} />
        </div>
        <div className="flex min-w-0 flex-col gap-1.5 sm:col-span-1">
          <Label htmlFor="number">{labels.address.number}</Label>
          <Input
            id="number"
            inputMode="numeric"
            autoComplete="off"
            {...register('address.number')}
            aria-invalid={!!errors.address?.number}
          />
          <FieldError message={errors.address?.number?.message} />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="complement">{labels.address.complement}</Label>
          <Input id="complement" autoComplete="address-line2" {...register('address.complement')} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="neighborhood">{labels.address.district}</Label>
          <Input
            id="neighborhood"
            autoComplete="address-level3"
            {...register('address.neighborhood')}
            aria-invalid={!!errors.address?.neighborhood}
          />
          <FieldError message={errors.address?.neighborhood?.message} />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-6">
        <div className="flex flex-col gap-1.5 sm:col-span-4">
          <Label htmlFor="city">{labels.address.city}</Label>
          <Input
            id="city"
            autoComplete="address-level2"
            {...register('address.city')}
            aria-invalid={!!errors.address?.city}
          />
          <FieldError message={errors.address?.city?.message} />
        </div>
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <Label htmlFor="state">UF</Label>
          <NativeSelect id="state" autoComplete="address-level1" {...register('address.state')}>
            {BRAZILIAN_STATES.map((state) => (
              <option key={state} value={state}>
                {state}
              </option>
            ))}
          </NativeSelect>
          <FieldError message={errors.address?.state?.message} />
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="deliveryNotes">{labels.address.notes}</Label>
        <Textarea
          id="deliveryNotes"
          rows={3}
          placeholder={labels.address.notesPlaceholder}
          {...register('address.deliveryNotes')}
        />
      </div>
    </fieldset>
  )
}
