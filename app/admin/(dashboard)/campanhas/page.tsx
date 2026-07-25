import {
  campaignRepository,
  productRepository,
  tenantRepository,
} from '@/lib/repositories'
import { CampaignsManager } from '@/components/admin/campaigns-manager'

export const dynamic = 'force-dynamic'

export default async function AdminCampaignsPage() {
  const [campaigns, products, tenant] = await Promise.all([
    campaignRepository.findAll().catch(() => []),
    productRepository.findAllForAdmin().catch(() => []),
    tenantRepository.me().catch(() => null),
  ])

  return (
    <CampaignsManager
      initial={campaigns}
      products={products}
      aiCopyEnabled={tenant?.aiCopyEnabled ?? false}
    />
  )
}
