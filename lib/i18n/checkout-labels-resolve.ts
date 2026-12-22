import type { CheckoutLabels } from './checkout-labels'

/**
 * Monta o objeto de textos do checkout a partir de um tradutor.
 *
 * Vive fora do resolvedor `server-only` porque o teste precisa dele: um teste
 * que montasse o objeto à mão passaria com chaves que não existem no catálogo,
 * que é exatamente o defeito que ele deveria pegar.
 */
export function checkoutLabelsFrom(
  t: (key: string, params?: Record<string, string>) => string,
  /*
   * Devolve a mensagem CRUA, sem formatar. Três frases do checkout têm
   * valores que só existem depois da hidratação — a taxa da zona escolhida, o
   * cupom digitado, o nome no cartão — e o servidor não tem como saber
   * nenhum deles. Elas descem como template e são interpoladas no cliente
   * (ver `lib/i18n/interpolate`).
   *
   * O default existe para o teste não ter de simular `t.raw` só por isso.
   */
  raw: (key: string) => string = (key) => t(key),
): CheckoutLabels {
  return {
    steps: {
      label: t('steps.label'),
      customer: t('steps.customer'),
      fulfillment: t('steps.fulfillment'),
      review: t('steps.review'),
      next: t('steps.next'),
      back: t('steps.back'),
    },
    customer: {
      legend: t('customer.legend'),
      name: t('customer.name'),
      phone: t('customer.phone'),
      phonePlaceholder: t('customer.phonePlaceholder'),
      email: t('customer.email'),
      emailPlaceholder: t('customer.emailPlaceholder'),
      emailHelp: t('customer.emailHelp'),
      emailTooltip: t('customer.emailTooltip'),
      date: t('customer.date'),
      window: t('customer.window'),
      anyWindow: t('customer.anyWindow'),
    },
    fulfillment: {
      legend: t('fulfillment.legend'),
      delivery: t('fulfillment.delivery'),
      // Função, e não string: a taxa só existe depois da consulta de CEP.
      deliveryFee: raw('fulfillment.deliveryFee'),
      freeDelivery: t('fulfillment.freeDelivery'),
      pickup: t('fulfillment.pickup'),
      pickupFree: t('fulfillment.pickupFree'),
      pickupUnavailable: t('fulfillment.pickupUnavailable'),
      pickupLegend: t('fulfillment.pickupLegend'),
      pickupChoose: t('fulfillment.pickupChoose'),
      pickupPlaceholder: t('fulfillment.pickupPlaceholder'),
    },
    shipping: {
      legend: t('shipping.legend'),
      quoting: t('shipping.quoting'),
      local: t('shipping.local'),
      // Templates: transportadora, serviço e prazo só existem depois da cotação.
      carrier: raw('shipping.carrier'),
      eta: raw('shipping.eta'),
      arrange: t('shipping.arrange'),
      document: t('shipping.document'),
      documentHelp: t('shipping.documentHelp'),
      documentPlaceholder: t('shipping.documentPlaceholder'),
      free: t('shipping.free'),
    },
    invoice: {
      document: t('invoice.document'),
      documentHelp: t('invoice.documentHelp'),
    },
    coupon: {
      legend: t('coupon.legend'),
      remove: t('coupon.remove'),
      label: t('coupon.label'),
      placeholder: t('coupon.placeholder'),
      applied: raw('coupon.applied'),
    },
    wallet: { legend: t('wallet.legend'), balance: t('wallet.balance') },
    giftCard: {
      legend: t('giftCard.legend'),
      description: t('giftCard.description'),
      preview: raw('giftCard.preview'),
      message: t('giftCard.message'),
      messagePlaceholder: t('giftCard.messagePlaceholder'),
      from: t('giftCard.from'),
      to: t('giftCard.to'),
      chooseTemplate: t('giftCard.chooseTemplate'),
      front: t('giftCard.front'),
      back: t('giftCard.back'),
      replay: t('giftCard.replay'),
      dragHint: t('giftCard.dragHint'),
      printed: t('giftCard.printed'),
      handwritten: t('giftCard.handwritten'),
      toLine: raw('giftCard.toLine'),
      fromLine: raw('giftCard.fromLine'),
    },
    summary: {
      title: t('summary.title'),
      empty: t('summary.empty'),
      subtotal: t('summary.subtotal'),
      giftCard: t('summary.giftCard'),
      deliveryFee: t('summary.deliveryFee'),
    },
    payment: {
      generating: t('payment.generating'),
      pix: t('payment.pix'),
      noCard: t('payment.noCard'),
      whatsapp: t('payment.whatsapp'),
      total: t('payment.total'),
      continue: t('payment.continue'),
      submit: t('payment.submit'),
    },
    address: {
      legend: t('address.legend'),
      recipient: t('address.recipient'),
      zipPlaceholder: t('address.zipPlaceholder'),
      zipLoading: t('address.zipLoading'),
      street: t('address.street'),
      number: t('address.number'),
      complement: t('address.complement'),
      district: t('address.district'),
      city: t('address.city'),
      notes: t('address.notes'),
      notesPlaceholder: t('address.notesPlaceholder'),
    },
  }
}
