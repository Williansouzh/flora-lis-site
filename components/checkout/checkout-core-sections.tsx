import type { FieldErrors, UseFormRegister } from 'react-hook-form'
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
}: FormSectionProps & {
  minDeliveryDate: string
  deliveryWindowLabels: DeliveryWindowLabels
}) {
  return (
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
      <div className="grid gap-4 sm:max-w-sm sm:grid-cols-2">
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
}: FormSectionProps & {
  pickupPoints: PickupPoint[]
  selectedPickupId?: string
  isPickup: boolean
  initialDeliveryFee: number
  zoneQuote: ZoneQuote | null
  cepLoading: boolean
  cepError: string | null
  lookupCep: (raw: string) => void | Promise<void>
}) {
  const hasPickup = pickupPoints.length > 0
  const effectiveDeliveryFee = zoneQuote?.fee ?? initialDeliveryFee

  return (
    <>
      <fieldset className="flex flex-col gap-4">
        <legend className="font-serif text-xl text-vinho">Como você prefere receber?</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${
            !isPickup ? 'border-vinho bg-rosa-claro/40' : 'border-border'
          }`}>
            <input type="radio" value="entrega" {...register('deliveryMethod')} className="mt-1" />
            <span>
              <span className="flex items-center gap-2 font-medium text-foreground">
                <MapPin className="size-4" /> Entrega no endereço
              </span>
              <span className="mt-0.5 block text-sm text-muted-foreground">
                {effectiveDeliveryFee > 0 ? (
                  <>Taxa de entrega: {formatCurrency(effectiveDeliveryFee)}</>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-md bg-musgo/12 px-2 py-0.5 text-xs font-medium text-musgo">
                    Frete grátis
                  </span>
                )}
              </span>
            </span>
          </label>
          <label className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${
            isPickup ? 'border-vinho bg-rosa-claro/40' : 'border-border'
          } ${!hasPickup ? 'pointer-events-none opacity-50' : ''}`}>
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
              <option value="" disabled>Selecione um ponto…</option>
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
        <CheckoutAddressSection
          register={register}
          errors={errors}
          zoneQuote={zoneQuote}
          cepLoading={cepLoading}
          cepError={cepError}
          lookupCep={lookupCep}
        />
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
}: FormSectionProps & {
  zoneQuote: ZoneQuote | null
  cepLoading: boolean
  cepError: string | null
  lookupCep: (raw: string) => void | Promise<void>
}) {
  return (
    <fieldset className="flex flex-col gap-4">
      <legend className="font-serif text-xl text-vinho">Endereço de entrega</legend>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="recipientName">Quem vai receber</Label>
        <Input id="recipientName" {...register('address.recipientName')} aria-invalid={!!errors.address?.recipientName} />
        <FieldError message={errors.address?.recipientName?.message} />
      </div>
      <div className="grid gap-4 sm:grid-cols-6">
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <Label htmlFor="zipCode">CEP</Label>
          <div className="relative">
            {(() => {
              const zipCodeField = register('address.zipCode')
              return (
                <Input
                  id="zipCode"
                  placeholder="00000-000"
                  {...zipCodeField}
                  onBlur={(event) => {
                    void zipCodeField.onBlur(event)
                    void lookupCep(event.currentTarget.value)
                  }}
                  aria-invalid={!!errors.address?.zipCode}
                />
              )
            })()}
            {cepLoading && <Search aria-label="Consultando CEP" className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 animate-pulse text-texto-suave" />}
          </div>
          {cepError && <p className="text-xs text-destructive">{cepError}</p>}
          {zoneQuote?.zoneName && (
            <p className="text-xs text-texto-suave">
              Frete para {zoneQuote.zoneName}:{' '}
              <strong>{zoneQuote.fee === 0 ? 'grátis' : formatCurrency(zoneQuote.fee)}</strong>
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
            {BRAZILIAN_STATES.map((state) => <option key={state} value={state}>{state}</option>)}
          </NativeSelect>
          <FieldError message={errors.address?.state?.message} />
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="deliveryNotes">Observações para entrega (opcional)</Label>
        <Textarea id="deliveryNotes" rows={3} placeholder="Ponto de referência, horário, etc." {...register('address.deliveryNotes')} />
      </div>
    </fieldset>
  )
}
