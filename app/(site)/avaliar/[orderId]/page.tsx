import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { notFound } from 'next/navigation'
import { apiFetch } from '@/lib/api/client'
import { SectionHeading } from '@/components/shared/section-heading'
import {
  ReviewForm,
  type ReviewableItem,
  type ReviewOccasionOption,
} from '@/components/reviews/review-form'

export const metadata: Metadata = {
  title: 'Avaliar meu pedido',
  robots: { index: false },
}

interface OrderForReview {
  orderId: string
  customerName: string
  deliverable: boolean
  items: ReviewableItem[]
  occasions: ReviewOccasionOption[]
}

/**
 * Página de avaliação, aberta pelo link do e-mail enviado uma semana após a
 * entrega.
 *
 * Não exige login de propósito: a maior parte dos pedidos de floricultura sai
 * como convidado, e obrigar a criar conta para avaliar é o jeito mais eficaz
 * de não receber avaliação nenhuma. A autorização vem do token do pedido — a
 * mesma capability do acompanhamento.
 */
export default async function AvaliarPage({
  params,
  searchParams,
}: {
  params: Promise<{ orderId: string }>
  searchParams: Promise<{ token?: string }>
}) {
  const tp = await getTranslations('storefront.pages.review')
  const { orderId } = await params
  const { token } = await searchParams
  if (!token) notFound()

  let order: OrderForReview
  try {
    order = await apiFetch<OrderForReview>(
      `/reviews/order/${encodeURIComponent(orderId)}?token=${encodeURIComponent(token)}`,
    )
  } catch {
    notFound()
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-12 md:px-6 md:py-16">
      <SectionHeading
        align="left"
        eyebrow={tp('eyebrow')}
        title={`Como foi, ${order.customerName.split(' ')[0]}?`}
        description={tp('description')}
      />

      {!order.deliverable ? (
        <p className="mt-8 rounded-xl border border-dashed border-border px-4 py-10 text-center text-texto-suave">
          A avaliação fica disponível assim que o pedido for entregue.
        </p>
      ) : (
        <div className="mt-8 flex flex-col gap-8">
          {order.items.map((item) => (
            <section
              key={item.productId}
              className="rounded-xl border border-border bg-card p-5"
            >
              <ReviewForm
                orderId={order.orderId}
                token={token}
                item={item}
                occasions={order.occasions}
              />
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
