import { campaignRepository } from '@/lib/repositories'
import { readJson, withAdminSession } from '@/lib/api/route-helpers'

/** Gera textos da campanha por IA. Validação do nome é do DTO da API. */
export const POST = withAdminSession(async ({ request }) => {
  const { name } = (await readJson(request)) as { name?: string }
  return campaignRepository.generateCopy(String(name ?? ''))
})
