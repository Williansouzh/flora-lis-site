import { orderRepository } from '@/lib/repositories'
import { OrdersManager } from '@/components/admin/orders-manager'

export const dynamic = 'force-dynamic'

export default async function AdminOrdersPage() {
  const orders = await orderRepository.findAll()
  return <OrdersManager initial={orders} />
}
