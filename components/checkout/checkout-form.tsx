'use client'

import { useEffect } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { checkoutSchema, type CheckoutFormValues } from '@/lib/validations/checkout'
import { useCartStore, selectSubtotal } from '@/store/cart-store'
import { useCheckoutUiStore } from '@/store/checkout-ui-store'
import type { PickupPoint } from '@/types/pickup-point'
import { useCepLookup } from './hooks/use-cep-lookup'
import { useCoupon } from './hooks/use-coupon'
import { useCheckoutSubmission } from './hooks/use-checkout-submission'
import { minimumDeliveryDate } from './checkout-date'
import {
  CheckoutActions,
  CheckoutCouponSection,
  CheckoutGiftCardSection,
} from './checkout-extras'
import {
  CheckoutCustomerSection,
  CheckoutFulfillmentSection,
} from './checkout-core-sections'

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
  const subtotal = useCartStore(selectSubtotal)
  const setGiftCardEnabled = useCheckoutUiStore((s) => s.setGiftCardEnabled)
  const setGiftCardPrice = useCheckoutUiStore((s) => s.setGiftCardPrice)
  const setDeliveryFee = useCheckoutUiStore((s) => s.setDeliveryFee)

  useEffect(() => {
    setGiftCardPrice(giftCardPrice)
  }, [giftCardPrice, setGiftCardPrice])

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
  const minDeliveryDate = minimumDeliveryDate(new Date(), deliveryTimeCutoffHour)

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
  const onSubmit = useCheckoutSubmission(setError, appliedCode)

  return (
    <form
      // Composto no evento (e não no render): `onSubmit` lê refs, e o React
      // Compiler só aceita isso em código que comprovadamente roda em evento.
      onSubmit={(e) => void handleSubmit(onSubmit)(e)}
      className="checkout-stagger flex flex-col gap-8"
      noValidate
    >
      <CheckoutCustomerSection
        register={register}
        errors={errors}
        minDeliveryDate={minDeliveryDate}
      />

      <CheckoutFulfillmentSection
        register={register}
        errors={errors}
        pickupPoints={pickupPoints}
        selectedPickupId={pickupPointId}
        isPickup={isPickup}
        initialDeliveryFee={initialDeliveryFee}
        zoneQuote={zoneQuote}
        cepLoading={cepLoading}
        cepError={cepError}
        lookupCep={lookupCep}
      />

      <CheckoutCouponSection
        input={couponInput}
        setInput={setCouponInput}
        status={couponStatus}
        error={couponError}
        appliedCode={appliedCode}
        apply={applyCoupon}
        remove={removeCoupon}
      />

      <CheckoutGiftCardSection
        enabled={!!giftCardEnabled}
        price={giftCardPrice}
        message={giftMessage}
        recipient={giftTo}
        register={register}
        errors={errors}
      />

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
      <CheckoutActions loading={isSubmitting} />
    </form>
  )
}
