import { deliveryZoneRepository } from '@/lib/repositories'
import { DeliveryZonesManager } from '@/components/admin/delivery-zones-manager'

export const dynamic = 'force-dynamic'

export default async function AdminDeliveryZonesPage() {
  const zones = await deliveryZoneRepository.findAll().catch(() => [])
  return <DeliveryZonesManager initial={zones} />
}
