import { campaignRepository, productRepository } from '@/lib/repositories'
import { CampaignsManager } from '@/components/admin/campaigns-manager'

export const dynamic = 'force-dynamic'

export default async function AdminCampaignsPage() {
  const [campaigns, products] = await Promise.all([
    campaignRepository.findAll().catch(() => []),
    productRepository.findAllForAdmin().catch(() => []),
  ])

  return <CampaignsManager initial={campaigns} products={products} />
}
