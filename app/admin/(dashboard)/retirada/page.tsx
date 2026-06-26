import { pickupPointRepository } from '@/lib/repositories'
import { PickupPointsManager } from '@/components/admin/pickup-points-manager'

export const dynamic = 'force-dynamic'

export default async function AdminPickupPointsPage() {
  const pickupPoints = await pickupPointRepository.findAllForAdmin()
  return <PickupPointsManager initial={pickupPoints} />
}
