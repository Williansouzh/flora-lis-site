'use client'

import { useEffect, useState } from 'react'
import type { CheckoutLabels } from '@/lib/i18n/checkout-labels'
import { LocaleLink } from '@/components/i18n/locale-link'
import { Check, Copy, MessageCircle } from 'lucide-react'
import type { Order } from '@/types/order'
import {
  buildWhatsAppUrl,
  type StoreContact,
} from '@/lib/services/whatsapp.service'
import { formatCurrency } from '@/lib/utils/format'
import { useCartStore } from '@/store/cart-store'
import { Button } from '@/components/ui/button'
import { PetalFall } from './petal-fall'

/**
 * Confirmação do pedido. Os dados de pagamento são SEMPRE os da loja
 * (`store`), nunca de constantes globais — em multi-tenant, uma chave Pix
 * global faria o cliente pagar a plataforma em vez da floricultura.
 */
export function OrderConfirmation({
  order,
  store,
  labels,
}: {
  order: Order
  store: StoreContact
  /** Textos resolvidos no servidor — ver `CheckoutLabels`. */
  labels: CheckoutLabels
}) {
  const clear = useCartStore((s) => s.clear)
  const [copied, setCopied] = useState<'brcode' | 'key' | null>(null)

  // O pedido já foi persistido no servidor; limpamos o carrinho local uma vez.
  useEffect(() => {
    clear()
  }, [clear])

  const whatsappUrl = buildWhatsAppUrl(order, store)
  const hasPix = Boolean(
    order.pixCode || (order.paymentRail !== 'mercadopago' && store.pixKey),
  )

  function openWhatsApp() {
    if (!whatsappUrl) return
    if (window.self !== window.top) {
      window.open(whatsappUrl, '_blank', 'noopener,noreferrer')
    } else {
      window.location.href = whatsappUrl
    }
  }

  async function copy(value: string, which: 'brcode' | 'key') {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(which)
      setTimeout(() => setCopied(null), 2000)
    } catch {
      setCopied(null)
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 pb-[max(2rem,env(safe-area-inset-bottom))] text-center sm:py-12">
      <PetalFall />
      <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-rosa-claro">
        <Check className="size-7 text-vinho" aria-hidden />
      </div>
      <h1 className="mt-5 font-serif text-2xl text-vinho sm:text-3xl text-balance">
        Pedido recebido com carinho!
      </h1>
      <p className="mt-2 text-muted-foreground text-pretty">
        Pedido{' '}
        <span className="font-medium text-foreground">
          #{order.id.slice(-6).toUpperCase()}
        </span>
        .{' '}
        {hasPix
          ? 'Para confirmar, faça o Pix abaixo e envie o comprovante pelo WhatsApp.'
          : 'A loja vai entrar em contato para combinar o pagamento.'}
      </p>

      {hasPix && (
        <section className="mt-6 rounded-xl border border-border bg-card p-4 text-left sm:mt-8 sm:p-6">
          <h2 className="font-serif text-xl text-vinho">
            {labels.payment.pix}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {order.paymentRail === 'mercadopago'
              ? 'Cobrança processada pelo Mercado Pago, com confirmação automática.'
              : 'Pix direto para a loja, com confirmação manual do comprovante.'}
          </p>
          {order.paymentFallbackUsed && (
            <p
              role="status"
              className="mt-3 border border-dourado/40 bg-dourado/10 px-3 py-2 text-sm text-tinta"
            >
              O Mercado Pago ficou indisponível e a loja ativou o Pix direto
              como contingência. O valor e o pedido não mudaram.
            </p>
          )}
          {store.pixReceiverName && (
            <p className="mt-1 text-sm text-muted-foreground">
              Favorecido: {store.pixReceiverName}
            </p>
          )}

          {order.pixCode ? (
            <div className="mt-4 rounded-lg bg-rosa-claro/60 px-4 py-3">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">
                Pix copia e cola (valor já incluso)
              </p>
              <p className="mt-1 line-clamp-2 break-all font-mono text-xs text-foreground">
                {order.pixCode}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-3 min-h-11 w-full sm:w-auto"
                onClick={() => copy(order.pixCode as string, 'brcode')}
              >
                {copied === 'brcode' ? (
                  <Check className="size-4" />
                ) : (
                  <Copy className="size-4" />
                )}
                {copied === 'brcode' ? 'Copiado' : 'Copiar código Pix'}
              </Button>
            </div>
          ) : null}

          {store.pixKey && order.paymentRail !== 'mercadopago' && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-rosa-claro/60 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-xs uppercase tracking-wide text-muted-foreground">
                  Chave Pix
                </p>
                <p className="break-all font-mono text-sm text-foreground">
                  {store.pixKey}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-11 w-full shrink-0 sm:w-auto"
                onClick={() => copy(store.pixKey as string, 'key')}
              >
                {copied === 'key' ? (
                  <Check className="size-4" />
                ) : (
                  <Copy className="size-4" />
                )}
                {copied === 'key' ? 'Copiado' : 'Copiar'}
              </Button>
            </div>
          )}

          <div className="mt-4 flex items-center justify-between border-t border-border pt-4">
            <span className="text-sm text-muted-foreground">
              {labels.payment.total}
            </span>
            <span className="font-serif text-2xl text-vinho">
              {formatCurrency(order.total)}
            </span>
          </div>
        </section>
      )}

      <span role="status" aria-live="polite" className="sr-only">
        {copied ? 'Copiado' : ''}
      </span>

      <div className="mt-6 flex flex-col gap-3">
        {whatsappUrl && (
          <Button
            type="button"
            size="lg"
            onClick={openWhatsApp}
            className="h-12 w-full"
          >
            <MessageCircle className="size-5" />
            {hasPix
              ? 'Enviar comprovante pelo WhatsApp'
              : 'Falar com a loja no WhatsApp'}
          </Button>
        )}
        <Button asChild variant="outline" className="h-12 w-full">
          <LocaleLink
            href={`/meu-pedido/${order.id}?token=${encodeURIComponent(order.accessToken ?? '')}`}
          >
            Acompanhar meu pedido
          </LocaleLink>
        </Button>
        <Button asChild variant="ghost" className="h-12 w-full">
          <LocaleLink href="/produtos">{labels.payment.continue}</LocaleLink>
        </Button>
      </div>
    </div>
  )
}
