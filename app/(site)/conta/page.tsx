import type { Metadata } from 'next'
import { LogOut } from 'lucide-react'
import { getCustomerSession } from '@/lib/services/customer-session'
import { apiFetch } from '@/lib/api/client'
import { SectionHeading } from '@/components/shared/section-heading'
import { CustomerAuth } from '@/components/account/customer-auth'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { formatCurrency, formatDateTime } from '@/lib/utils/format'
import { ORDER_STATUS_LABELS, type Order, type OrderStatus } from '@/types/order'
import { customerLogoutAction } from './actions'

export const metadata: Metadata = {
  title: 'Minha conta',
  robots: { index: false },
}

/*
 * Cor por status, e não por estética. O lojista escaneia esta lista dezenas de
 * vezes por dia: o que exige AÇÃO dele (pendente, em preparo) puxa atenção; o
 * que já terminou (entregue) recua; cancelado usa o tom de erro.
 */
const STATUS_VARIANT: Record<
  OrderStatus,
  'rosa' | 'dourado' | 'vinho' | 'neutral' | 'esgotado' | 'sucesso' | 'alerta' | 'perigo'
> = {
  pendente: 'alerta',
  confirmado: 'rosa',
  em_preparo: 'vinho',
  em_entrega: 'dourado',
  entregue: 'sucesso',
  cancelado: 'perigo',
}

async function getMyOrders(): Promise<Order[]> {
  try {
    const { orders } = await apiFetch<{ orders: Order[] }>('/orders/me', {
      auth: 'customer',
    })
    return orders
  } catch {
    return []
  }
}

export default async function ContaPage() {
  const session = await getCustomerSession()

  if (!session) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12 md:px-6 md:py-16">
        <SectionHeading
          eyebrow="Minha conta"
          title="Entre ou crie sua conta"
          description="Acompanhe seus pedidos e agilize o checkout. O login é opcional."
        />
        <div className="mt-8">
          <CustomerAuth />
        </div>
      </div>
    )
  }

  const orders = await getMyOrders()

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 md:px-6 md:py-16">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <SectionHeading
          align="left"
          eyebrow="Minha conta"
          title={`Olá, ${session.name.split(' ')[0]}`}
          description={session.email}
        />
        <form action={customerLogoutAction}>
          <Button type="submit" variant="outline" size="sm">
            <LogOut className="size-4" />
            Sair
          </Button>
        </form>
      </div>

      <section className="mt-8">
        <h2 className="font-serif text-xl text-vinho">Meus pedidos</h2>
        {orders.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-border py-12 text-center text-texto-suave">
            Você ainda não fez pedidos por aqui.
          </p>
        ) : (
          <ul className="mt-4 space-y-3">
            {orders.map((order) => (
              <li
                key={order.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-5 py-4"
              >
                <div>
                  <p className="text-sm text-texto-suave">
                    {formatDateTime(order.createdAt)} · {order.items.length} item(ns)
                  </p>
                  <p className="font-medium text-foreground">
                    {order.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <Badge variant={STATUS_VARIANT[order.status]}>
                    {ORDER_STATUS_LABELS[order.status]}
                  </Badge>
                  <span className="font-medium text-bordo">
                    {formatCurrency(order.total)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
