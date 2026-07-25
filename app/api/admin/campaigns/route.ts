import { NextResponse } from 'next/server'
import { campaignRepository } from '@/lib/repositories'
import { readJson, withAdminSession } from '@/lib/api/route-helpers'
import type { CampaignInput } from '@/types/campaign'

export const GET = withAdminSession(async () => ({
  campaigns: await campaignRepository.findAll(),
}))

export const POST = withAdminSession(async ({ request }) => {
  // A validação de shape é feita pela API NestJS (DTO).
  const campaign = await campaignRepository.create(
    (await readJson(request)) as CampaignInput,
  )
  return NextResponse.json({ campaign }, { status: 201 })
})
