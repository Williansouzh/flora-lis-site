import { notFound, redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { getCurrentSession } from '@/lib/services/auth.service'
import { orderRepository } from '@/lib/repositories'
import { ReceiptToolbar } from '@/components/admin/orders/receipt-toolbar'
import { GiftCardPrintSheet } from '@/components/admin/orders/gift-card-print-sheet'

export const dynamic = 'force-dynamic'

/**
 * Cartão do pedido para a produção. Usa a CÓPIA do modelo congelada no
 * pedido: se a loja trocar a foto ou a área do texto depois, este pedido sai
 * como o cliente viu. Rota fora do grupo `(dashboard)`, como o recibo, para
 * imprimir sem o menu do painel.
 */
export default async function OrderGiftCardPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const session = await getCurrentSession()
  if (!session) redirect('/admin/login')
  const t = await getTranslations('admin.orders.cardPrint')

  const { id } = await params
  const order = await orderRepository.findById(id).catch(() => null)
  if (!order?.giftCard) notFound()
  const { giftCard } = order
  const template = giftCard.template

  return (
    <div className="mx-auto max-w-2xl px-6 py-8 text-sm text-foreground print:max-w-none print:p-0">
      <ReceiptToolbar />
      <div className="mb-6 flex flex-col gap-1 print:hidden">
        <h1 className="font-serif text-2xl text-vinho">
          {t('title', { id: order.id.slice(-6).toUpperCase() })}
        </h1>
        {template ? (
          <p className="text-texto-suave">
            {template.finish === 'printed'
              ? t('printedHint', { name: template.name })
              : t('handwrittenHint', { name: template.name })}
          </p>
        ) : (
          <p className="text-texto-suave">{t('noTemplate')}</p>
        )}
      </div>
      {template ? (
        <GiftCardPrintSheet
          template={template}
          to={giftCard.to ?? ''}
          message={giftCard.message}
          from={giftCard.from ?? ''}
          labels={{
            showBackground: t('showBackground'),
            toLine: t.raw('toLine') as string,
            fromLine: t.raw('fromLine') as string,
          }}
        />
      ) : (
        <p className="whitespace-pre-line rounded-lg bg-creme/60 p-4 italic">{giftCard.message}</p>
      )}
    </div>
  )
}
