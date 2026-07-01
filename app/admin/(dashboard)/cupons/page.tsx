import type { Metadata } from 'next'
import { couponRepository } from '@/lib/repositories'
import { CouponsManager } from '@/components/admin/coupons-manager'

export const metadata: Metadata = { title: 'Cupons — Admin' }
export const dynamic = 'force-dynamic'

export default async function AdminCuponsPage() {
  const initial = await couponRepository.findAllPaginated(1, 20)
  return <CouponsManager initial={initial} />
}
