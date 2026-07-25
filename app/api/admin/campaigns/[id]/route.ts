import { revalidateTag } from 'next/cache'
import { campaignRepository } from '@/lib/repositories'
import { campaignTag, getTenantHost } from '@/lib/api/public-cache'
import { readJson, withAdminSession } from '@/lib/api/route-helpers'
import type { CampaignInput } from '@/types/campaign'

export const PUT = withAdminSession<{ id: string }>(async ({ request, context }) => {
  const { id } = await context.params
  const campaign = await campaignRepository.update(
    id,
    (await readJson(request)) as CampaignInput,
  )
  revalidateTag(campaignTag(await getTenantHost()), 'max')
  return { campaign }
})

export const DELETE = withAdminSession<{ id: string }>(async ({ context }) => {
  const { id } = await context.params
  await campaignRepository.delete(id)
  revalidateTag(campaignTag(await getTenantHost()), 'max')
  return { success: true }
})
