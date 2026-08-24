import type { ReactNode } from 'react'

/**
 * Textos do checkout, resolvidos no servidor e passados como um objeto.
 *
 * As seções do checkout parecem componentes de servidor — não têm
 * `'use client'` — mas recebem o `register` do react-hook-form, o que só
 * acontece dentro de um componente de cliente. Na prática elas vivem no bundle
 * do navegador, e um `useTranslations` aqui traria o runtime ICU (~11,7 KB
 * gzip) para a página que mais importa converter (ADR-0010).
 *
 * Um objeto aninhado, e não ~40 props: o checkout já recebe doze props de
 * dados, e afogá-las em texto tornaria a assinatura ilegível.
 */
export interface CheckoutLabels {
  customer: {
    legend: string
    name: string
    phone: string
    phonePlaceholder: string
    email: string
    emailPlaceholder: string
    emailHelp: string
    emailTooltip: string
    date: string
    window: string
    anyWindow: string
  }
  fulfillment: {
    legend: string
    delivery: string
    /** Já formatado com a taxa — a moeda é da loja. */
    deliveryFee: (fee: string) => string
    freeDelivery: string
    pickup: string
    pickupFree: string
    pickupUnavailable: string
    pickupLegend: string
    pickupChoose: string
    pickupPlaceholder: string
  }
  coupon: {
    legend: string
    remove: string
    label: string
    placeholder: string
    /** Nó React: o código do cupom vai em negrito no meio da frase. */
    applied: (code: string) => ReactNode
  }
  wallet: { legend: string; balance: string }
  giftCard: {
    legend: string
    description: string
    preview: (name: string) => string
    message: string
    messagePlaceholder: string
    from: string
    to: string
  }
  summary: {
    empty: string
    subtotal: string
    giftCard: string
    deliveryFee: string
  }
  payment: {
    generating: string
    pix: string
    noCard: string
    whatsapp: string
    total: string
    continue: string
    submit: string
  }
  address: {
    legend: string
    recipient: string
    zipPlaceholder: string
    zipLoading: string
    street: string
    number: string
    complement: string
    district: string
    city: string
    notes: string
    notesPlaceholder: string
  }
}

export const CHECKOUT_CUSTOMER_KEYS = [
  'legend',
  'name',
  'phone',
  'phonePlaceholder',
  'email',
  'emailPlaceholder',
  'emailHelp',
  'emailTooltip',
  'date',
  'window',
  'anyWindow',
] as const

export const CHECKOUT_FULFILLMENT_KEYS = [
  'legend',
  'delivery',
  'freeDelivery',
  'pickup',
  'pickupFree',
  'pickupUnavailable',
  'pickupLegend',
  'pickupChoose',
  'pickupPlaceholder',
] as const

export const CHECKOUT_ADDRESS_KEYS = [
  'legend',
  'recipient',
  'zipPlaceholder',
  'zipLoading',
  'street',
  'number',
  'complement',
  'district',
  'city',
  'notes',
  'notesPlaceholder',
] as const
