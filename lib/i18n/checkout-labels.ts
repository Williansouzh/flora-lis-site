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
  steps: {
    label: string
    customer: string
    fulfillment: string
    review: string
    next: string
    back: string
  }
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
    /**
     * Template com `{fee}` — a taxa depende da zona que o cliente escolher,
     * e só existe depois da hidratação. Interpolar com `interpolate()`.
     */
    deliveryFee: string
    freeDelivery: string
    pickup: string
    pickupFree: string
    pickupUnavailable: string
    pickupLegend: string
    pickupChoose: string
    pickupPlaceholder: string
  }
  /** Frete nacional (Melhor Envio) no checkout. `carrier` e `eta` são templates (`{carrier}`/`{service}`, `{days}`). */
  shipping: {
    legend: string
    quoting: string
    local: string
    carrier: string
    eta: string
    arrange: string
    document: string
    documentHelp: string
    documentPlaceholder: string
    free: string
  }
  /** CPF/CNPJ de quem compra, para a nota fiscal. */
  invoice: {
    document: string
    documentHelp: string
  }
  coupon: {
    legend: string
    remove: string
    label: string
    placeholder: string
    /**
     * Template com `{code}` e a ênfase `<b>` — o código é digitado pelo
     * cliente. Montar com `interpolateParts()`.
     */
    applied: string
  }
  wallet: { legend: string; balance: string }
  giftCard: {
    legend: string
    description: string
    /** Template com `{name}` — quem recebe é digitado no formulário. */
    preview: string
    message: string
    messagePlaceholder: string
    from: string
    to: string
    /** Modelos de cartão (prévia 3D) — só aparecem se a loja cadastrou. */
    chooseTemplate: string
    front: string
    back: string
    replay: string
    dragHint: string
    printed: string
    handwritten: string
    /** Templates com `{name}`: o que vai escrito no cartão. */
    toLine: string
    fromLine: string
  }
  summary: {
    title: string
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

export const CHECKOUT_SHIPPING_KEYS = [
  'legend',
  'quoting',
  'local',
  'carrier',
  'eta',
  'arrange',
  'document',
  'documentHelp',
  'documentPlaceholder',
  'free',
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
