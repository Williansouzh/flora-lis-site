import type { Metadata } from 'next'
import { couponRepository } from '@/lib/repositories'
import { CouponsManager } from '@/components/admin/coupons-manager'

export const metadata: Metadata = { title: 'Cupons — Admin' }
export const dynamic = 'force-dynamic'

export default async function AdminCuponsPage() {
  const coupons = await couponRepository.findAll()
  return <CouponsManager initial={coupons} />
}
