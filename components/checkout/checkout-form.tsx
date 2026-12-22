'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { CheckoutLabels } from '@/lib/i18n/checkout-labels'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  checkoutSchemaFor,
  type CheckoutFormValues,
} from '@/lib/validations/checkout'
import type { OrderFieldConfig } from '@/types/order-fields'
import type { ButtonLoaderStyle } from '@/types/loading'
import { DynamicOrderFields } from '@/components/order-fields/dynamic-order-fields'
import { useCartStore, selectSubtotal } from '@/store/cart-store'
import { useCheckoutUiStore } from '@/store/checkout-ui-store'
import type { PickupPoint } from '@/types/pickup-point'
import type { GiftCardTemplate } from '@/types/gift-card'
import type { GiftCardFace } from '@/components/gift-card/gift-card-3d'
import { useCepLookup } from './hooks/use-cep-lookup'
import { useShippingQuote } from './hooks/use-shipping-quote'
import { CheckoutBuyerDocument } from './checkout-buyer-document'
import {
  CheckoutShippingOptions,
  LOCAL_CHOICE,
  shippingChoiceOptions,
} from './checkout-shipping'
import { useCoupon } from './hooks/use-coupon'
import { useCashback } from './hooks/use-cashback'
import { useCheckoutSubmission } from './hooks/use-checkout-submission'
import { minimumDeliveryDate } from './checkout-date'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  CheckoutActions,
  CheckoutCashbackSection,
  CheckoutCouponSection,
  CheckoutGiftCardSection,
} from './checkout-extras'
import {
  CheckoutCustomerSection,
  CheckoutFulfillmentSection,
  type DeliveryWindowLabels,
} from './checkout-core-sections'

export function CheckoutForm({
  pickupPoints,
  giftCardPrice,
  giftCardTemplates = [],
  giftCardStageAccent,
  deliveryFee: initialDeliveryFee,
  deliveryTimeCutoffHour = 16,
  orderFields,
  buyerDocumentRequired = false,
  buttonLoaderStyle,
  deliveryWindowLabels,
  labels,
}: {
  pickupPoints: PickupPoint[]
  giftCardPrice: number
  /** Modelos ATIVOS de cartão da loja (prévia 3D). Vazio = cartão só texto. */
  giftCardTemplates?: GiftCardTemplate[]
  /** Cor do palco do cartão 3D (derivada da cor da loja). */
  giftCardStageAccent?: string
  deliveryFee: number
  deliveryTimeCutoffHour?: number
  /** Campos extras ligados pela loja (Aparência → Campos do pedido). */
  orderFields?: OrderFieldConfig[]
  /** A loja emite nota na entrega: pede o CPF/CNPJ de quem compra. */
  buyerDocumentRequired?: boolean
  /** Rótulos das janelas de entrega, resolvidos no servidor. */
  deliveryWindowLabels: DeliveryWindowLabels
  /** Estilo de espera dos botões (Aparência → Carregamento). */
  buttonLoaderStyle?: ButtonLoaderStyle
  /** Textos do checkout, resolvidos no servidor — ver `CheckoutLabels`. */
  labels: CheckoutLabels
}) {
  const subtotal = useCartStore(selectSubtotal)
  const setGiftCardEnabled = useCheckoutUiStore((s) => s.setGiftCardEnabled)
  const setGiftCardPrice = useCheckoutUiStore((s) => s.setGiftCardPrice)
  const setDeliveryFee = useCheckoutUiStore((s) => s.setDeliveryFee)
  const couponDiscount = useCheckoutUiStore((s) => s.couponDiscount)
  const deliveryFee = useCheckoutUiStore((s) => s.deliveryFee)

  useEffect(() => {
    setGiftCardPrice(giftCardPrice)
  }, [giftCardPrice, setGiftCardPrice])

  /*
   * O resolver depende da configuração da loja (quais campos extras são
   * obrigatórios) — por isso o schema é montado aqui, e memoizado: recriá-lo a
   * cada render trocaria o resolver do formulário em toda tecla digitada.
   */
  const schema = useMemo(
    () => checkoutSchemaFor(orderFields, buyerDocumentRequired),
    [orderFields, buyerDocumentRequired],
  )

  const {
    register,
    handleSubmit,
    control,
    setValue,
    setError,
    trigger,
    formState: { errors, isSubmitting },
  } = useForm<CheckoutFormValues>({
    resolver: zodResolver(schema),
    // As etapas desmontam seções inteiras; manter os valores registrados evita
    // perder o que o cliente já digitou ao voltar para uma etapa anterior.
    shouldUnregister: false,
    defaultValues: {
      deliveryMethod: 'entrega',
      address: { state: 'SP' },
      giftCardEnabled: false,
      giftCard: { message: '', from: '', to: '', templateId: giftCardTemplates[0]?.id ?? '' },
      deliveryTimeWindow: null,
      extraFields: {},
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
  const giftFrom = useWatch({ control, name: 'giftCard.from' }) ?? ''
  const giftTemplateId = useWatch({ control, name: 'giftCard.templateId' }) ?? ''
  // Face do cartão 3D: o formulário a controla (focar a mensagem vira o cartão).
  const [cardFace, setCardFace] = useState<GiftCardFace>('front')
  const extraFields = useWatch({ control, name: 'extraFields' }) ?? {}
  const isPickup = deliveryMethod === 'retirada'
  const zipCode = useWatch({ control, name: 'address.zipCode' })
  const cartItems = useCartStore((s) => s.items)
  const [step, setStep] = useState(0)
  const steps = [labels.steps.customer, labels.steps.fulfillment, labels.steps.review]

  useEffect(() => {
    setGiftCardEnabled(!!giftCardEnabled)
  }, [giftCardEnabled, setGiftCardEnabled])

  // CEP (auto-fill + cotação de frete por zona) — ver hooks/use-cep-lookup.
  const { cepLoading, cepError, zoneQuote, lookupCep } = useCepLookup(setValue)

  /*
   * Frete nacional (Melhor Envio). Só aparece quando a loja o oferece para este CEP;
   * sem cotação utilizável o checkout é o de sempre (entrega local por zona).
   */
  const shippingQuote = useShippingQuote(zipCode, cartItems, !isPickup)
  const localFee = zoneQuote?.fee ?? initialDeliveryFee
  const shippingOptions = useMemo(
    () => shippingChoiceOptions(shippingQuote.quote, zoneQuote?.zoneName ?? null, labels, localFee),
    [shippingQuote.quote, zoneQuote?.zoneName, labels, localFee],
  )
  const [pickedShipping, setPickedShipping] = useState<string | null>(null)
  // Sem escolha do cliente, vale a primeira opção (a entrega local, quando existe; senão a mais barata que a API devolveu).
  const shippingChoice = shippingOptions.some((option) => option.id === pickedShipping)
    ? (pickedShipping as string)
    : (shippingOptions[0]?.id ?? LOCAL_CHOICE)
  const chosenShipping = shippingOptions.find((option) => option.id === shippingChoice)
  const nationalSelected = Boolean(chosenShipping?.national)

  useEffect(() => {
    setValue('shipping.serviceId', shippingOptions.length > 0 && !isPickup ? shippingChoice : '')
    // Transportadora não combina data nem horário: o que o cliente marcou na etapa 1 não se aplica.
    if (nationalSelected) {
      setValue('deliveryDate', '')
      setValue('deliveryTimeWindow', null)
    }
  }, [shippingChoice, shippingOptions, isPickup, nationalSelected, setValue])

  useEffect(() => {
    if (isPickup) {
      setDeliveryFee(0)
      return
    }
    setDeliveryFee(chosenShipping && shippingChoice !== LOCAL_CHOICE ? chosenShipping.fee : localFee)
  }, [isPickup, chosenShipping, shippingChoice, localFee, setDeliveryFee])

  /*
   * Erros dos campos extras, achatados para `nome → mensagem`. O RHF os
   * entrega aninhados sob `extraFields`, e o renderizador é compartilhado com
   * o PDV — que não conhece o formato do react-hook-form.
   */
  const extraFieldErrors = Object.fromEntries(
    Object.entries(errors.extraFields ?? {}).map(([name, error]) => [
      name,
      (error as { message?: string })?.message ?? '',
    ]),
  )

  // Min delivery date: today if before cutoff, tomorrow otherwise
  const minDeliveryDate = minimumDeliveryDate(
    new Date(),
    deliveryTimeCutoffHour,
  )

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

  /*
   * Carteira. O valor a pagar considerado aqui já desconta o cupom e soma
   * frete/cartão — é sobre ele que incide o teto de uso do saldo, e não sobre
   * o subtotal, senão o cliente veria um valor que a API depois recusaria.
   */
  const payable = Math.max(
    0,
    subtotal -
      couponDiscount +
      deliveryFee +
      (giftCardEnabled ? giftCardPrice : 0),
  )
  const cashback = useCashback(payable)
  const onSubmit = useCheckoutSubmission(setError, appliedCode)

  const stepFields = [
    ['customerName', 'customerPhone', 'customerEmail', 'deliveryDate', 'deliveryTimeWindow'],
    ['deliveryMethod', 'pickupPointId', 'address', 'shipping', 'buyerDocument'],
  ] as const

  function goToStep(next: number) {
    setStep(next)
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

  const rootErrorRef = useRef<HTMLParagraphElement>(null)
  const rootError = errors.root?.message
  useEffect(() => {
    if (rootError) rootErrorRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [rootError])

  async function nextStep() {
    const valid = await trigger(stepFields[step] as never, { shouldFocus: true })
    if (valid) goToStep(Math.min(step + 1, steps.length - 1))
  }

  return (
    <form
      id="checkout-form"
      // Composto no evento (e não no render): `onSubmit` lê refs, e o React
      // Compiler só aceita isso em código que comprovadamente roda em evento.
      onSubmit={(e) => void handleSubmit(onSubmit)(e)}
      className="checkout-stagger flex min-w-0 flex-col gap-6 sm:gap-8"
      noValidate
    >
      <nav aria-label={labels.steps.label} className="border-b border-border pb-4 sm:pb-5">
        <ol className="grid grid-cols-3 gap-2">
          {steps.map((label, index) => {
            const current = index === step
            const completed = index < step
            return <li key={label} className="min-w-0">
              <button
                type="button"
                disabled={index > step}
                onClick={() => index < step && goToStep(index)}
                aria-current={current ? 'step' : undefined}
                className="flex min-h-11 w-full flex-col items-center gap-1.5 text-center disabled:cursor-default sm:flex-row sm:gap-2 sm:text-left"
              >
                <span className={`grid size-8 shrink-0 place-items-center rounded-full border text-xs font-semibold ${current ? 'border-vinho bg-vinho text-primary-foreground' : completed ? 'border-musgo bg-musgo text-primary-foreground' : 'border-border text-muted-foreground'}`}>{completed ? '✓' : index + 1}</span>
                <span className={`w-full text-xs leading-tight sm:truncate sm:text-sm ${current ? 'font-semibold text-foreground' : 'text-muted-foreground'}`}>{label}</span>
              </button>
            </li>
          })}
        </ol>
      </nav>

      {step === 0 && <CheckoutCustomerSection
        deliveryWindowLabels={deliveryWindowLabels}
        register={register}
        errors={errors}
        minDeliveryDate={minDeliveryDate}
        labels={labels}
      />}

      {step === 1 && <CheckoutFulfillmentSection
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
        labels={labels}
        shippingSlot={
          <>
            <CheckoutShippingOptions
              options={shippingOptions}
              loading={shippingQuote.status === 'loading'}
              selected={shippingChoice}
              onSelect={setPickedShipping}
              register={register}
              errors={errors}
              labels={labels}
            />
            {buyerDocumentRequired && !isPickup && (
              <CheckoutBuyerDocument register={register} errors={errors} labels={labels} />
            )}
          </>
        }
      />}

      {step === 2 && <>
        <DynamicOrderFields
          configs={orderFields}
          values={extraFields as Record<string, string>}
          errors={extraFieldErrors}
          onChange={(name, value) =>
            setValue(`extraFields.${name}`, value, { shouldValidate: false })
          }
        />

        <CheckoutCouponSection
          labels={labels}
          input={couponInput}
          setInput={setCouponInput}
          status={couponStatus}
          error={couponError}
          appliedCode={appliedCode}
          apply={applyCoupon}
          remove={removeCoupon}
        />

        {cashback.canUse && cashback.wallet && (
          <CheckoutCashbackSection
            labels={labels}
            balance={cashback.wallet.cashbackBalance}
            usable={cashback.usable}
            tierName={cashback.wallet.tierName}
            enabled={cashback.enabled}
            setEnabled={cashback.setEnabled}
          />
        )}

        <CheckoutGiftCardSection
          labels={labels}
          enabled={!!giftCardEnabled}
          price={giftCardPrice}
          message={giftMessage}
          recipient={giftTo}
          sender={giftFrom}
          templates={giftCardTemplates}
          stageAccent={giftCardStageAccent}
          templateId={giftTemplateId}
          face={cardFace}
          onFaceChange={setCardFace}
          register={register}
          errors={errors}
        />
      </>}

      {errors.root && (
        <p
          ref={rootErrorRef}
          role="alert"
          className="rounded-md bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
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
      {step < 2 ? (
        <div className="sticky bottom-0 z-30 -mx-4 flex flex-col-reverse gap-1 border-t border-border bg-background px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:static sm:mx-0 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:bg-transparent sm:px-0 sm:pb-0 sm:pt-5">
          {step > 0 ? (
            <button
              type="button"
              onClick={() => goToStep(step - 1)}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg text-sm font-medium text-muted-foreground hover:text-foreground sm:justify-start"
            >
              <ArrowLeft className="size-4" />{labels.steps.back}
            </button>
          ) : (
            <span className="hidden sm:block" />
          )}
          <Button type="button" onClick={() => void nextStep()} className="min-h-12 w-full gap-2 px-6 sm:w-auto">
            {labels.steps.next}<ArrowRight className="size-4" />
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-4 border-t border-border pt-5">
          <button
            type="button"
            onClick={() => goToStep(step - 1)}
            className="inline-flex min-h-11 self-start items-center gap-2 pr-3 text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" />{labels.steps.back}
          </button>
          <CheckoutActions
            formId="checkout-form"
            labels={labels}
            loading={isSubmitting}
            buttonLoaderStyle={buttonLoaderStyle}
          />
        </div>
      )}
    </form>
  )
}
