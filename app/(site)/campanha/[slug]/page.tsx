import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { campaignRepository, tenantRepository } from '@/lib/repositories'
import { STORE_NAME } from '@/lib/constants'
import { Hero } from '@/components/home/hero'
import { CampaignCollection } from '@/components/home/campaign-collection'

export const dynamic = 'force-dynamic'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const active = await campaignRepository.bySlug(slug).catch(() => null)
  if (!active?.campaign) return { title: 'Campanha não encontrada' }
  return {
    title: active.campaign.name,
    description: active.campaign.heroSubtitle || undefined,
  }
}

export default async function CampaignPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const [active, store] = await Promise.all([
    campaignRepository.bySlug(slug).catch(() => null),
    tenantRepository.current().catch(() => null),
  ])

  if (!active?.campaign) notFound()
  const { campaign, products } = active
  const storeName = store?.name ?? STORE_NAME

  return (
    <>
      <Hero
        title={campaign.heroTitle}
        subtitle={campaign.heroSubtitle}
        image={campaign.heroImage}
        style={campaign.layout === 'em_flor' ? 'em_flor' : 'imersivo'}
        flowerAccent={campaign.accentColor}
        storeName={storeName}
        eyebrow={campaign.name}
        ctaLabel={campaign.ctaLabel || undefined}
        ctaHref={campaign.ctaHref || '#colecao'}
      />
      <div id="colecao">
        <CampaignCollection title={campaign.collectionTitle} products={products} />
      </div>
    </>
  )
}
