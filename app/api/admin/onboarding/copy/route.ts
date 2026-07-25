import { tenantRepository } from '@/lib/repositories'
import { readJson, withAdminSession } from '@/lib/api/route-helpers'
import type { StoreProfile } from '@/types/settings'

/**
 * Gera os textos do banner por IA a partir do perfil da loja. A validação
 * profunda (enums, tamanho) é do DTO da API; aqui só repassamos o objeto.
 */
export const POST = withAdminSession(async ({ request }) => {
  const profile = (await readJson(request)) as StoreProfile
  return tenantRepository.generateOnboardingCopy(profile)
})
