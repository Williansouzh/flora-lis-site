import { campaignRepository } from '@/lib/repositories'
import { readJson, withAdminSession } from '@/lib/api/route-helpers'
import type { CampaignInput } from '@/types/campaign'

export const PUT = withAdminSession<{ id: string }>(async ({ request, context }) => {
  const { id } = await context.params
  const campaign = await campaignRepository.update(
    id,
    (await readJson(request)) as CampaignInput,
  )
  return { campaign }
})

export const DELETE = withAdminSession<{ id: string }>(async ({ context }) => {
  const { id } = await context.params
  await campaignRepository.delete(id)
  return { success: true }
})
