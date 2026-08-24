import type { ReactNode } from 'react'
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
   * Separado do `t` porque só UMA frase precisa de marcação — o código do
   * cupom em negrito no meio dela. Opcional para o teste não ter de simular
   * `t.rich` só por causa disso; sem ele, a frase sai como texto simples.
   */
  rich: (key: string, params: Record<string, string>) => ReactNode = (
    key,
    params,
  ) => t(key, params),
): CheckoutLabels {
  return {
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
      deliveryFee: (fee: string) => t('fulfillment.deliveryFee', { fee }),
      freeDelivery: t('fulfillment.freeDelivery'),
      pickup: t('fulfillment.pickup'),
      pickupFree: t('fulfillment.pickupFree'),
      pickupUnavailable: t('fulfillment.pickupUnavailable'),
      pickupLegend: t('fulfillment.pickupLegend'),
      pickupChoose: t('fulfillment.pickupChoose'),
      pickupPlaceholder: t('fulfillment.pickupPlaceholder'),
    },
    coupon: {
      legend: t('coupon.legend'),
      remove: t('coupon.remove'),
      label: t('coupon.label'),
      placeholder: t('coupon.placeholder'),
      applied: (code: string) => rich('coupon.applied', { code }),
    },
    wallet: { legend: t('wallet.legend'), balance: t('wallet.balance') },
    giftCard: {
      legend: t('giftCard.legend'),
      description: t('giftCard.description'),
      preview: (name: string) => t('giftCard.preview', { name }),
      message: t('giftCard.message'),
      messagePlaceholder: t('giftCard.messagePlaceholder'),
      from: t('giftCard.from'),
      to: t('giftCard.to'),
    },
    summary: {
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
