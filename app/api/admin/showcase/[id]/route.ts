import { showcaseRepository } from '@/lib/repositories'
import { readJson, withSuperAdminSession } from '@/lib/api/route-helpers'
import type { ShowcaseItemInput } from '@/types/showcase'

export const PUT = withSuperAdminSession<{ id: string }>(
  async ({ request, context }) => {
    const { id } = await context.params
    const item = await showcaseRepository.update(
      id,
      (await readJson(request)) as ShowcaseItemInput,
    )
    return { item }
  },
)

export const DELETE = withSuperAdminSession<{ id: string }>(
  async ({ context }) => {
    const { id } = await context.params
    await showcaseRepository.delete(id)
    return { success: true }
  },
)
