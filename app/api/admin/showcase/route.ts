import { NextResponse } from 'next/server'
import { showcaseRepository } from '@/lib/repositories'
import { readJson, withSuperAdminSession } from '@/lib/api/route-helpers'
import type { ShowcaseItemInput } from '@/types/showcase'

export const GET = withSuperAdminSession(async () => ({
  items: await showcaseRepository.listAll(),
}))

export const POST = withSuperAdminSession(async ({ request }) => {
  const item = await showcaseRepository.create(
    (await readJson(request)) as ShowcaseItemInput,
  )
  return NextResponse.json({ item }, { status: 201 })
})
