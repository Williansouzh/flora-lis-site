import { orderRepository } from '@/lib/repositories'
import { OrdersManager } from '@/components/admin/orders-manager'

export const dynamic = 'force-dynamic'

export default async function AdminOrdersPage() {
  const initial = await orderRepository.findAllPaginated({ page: 1, limit: 20 })
  return <OrdersManager initial={initial} />
}
