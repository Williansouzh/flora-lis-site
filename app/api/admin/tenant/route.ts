import { tenantRepository } from '@/lib/repositories'
import { ApiError } from '@/lib/api/client'
import { readJson, withAdminSession } from '@/lib/api/route-helpers'

/** Dados da loja atual (plano, limites, onboarding) para o painel. */
export const GET = withAdminSession(() => tenantRepository.me())

/** Atualiza a própria loja (nome, domínio próprio, conclusão do onboarding). */
export const PATCH = withAdminSession(async ({ request }) => {
  const { name, customDomain, onboardingCompleted } = (await readJson(
    request,
  )) as Record<string, unknown>

  const patch: Parameters<typeof tenantRepository.updateMe>[0] = {}
  if (typeof name === 'string') patch.name = name
  if (typeof customDomain === 'string') patch.customDomain = customDomain
  if (typeof onboardingCompleted === 'boolean') patch.onboardingCompleted = onboardingCompleted
  if (Object.keys(patch).length === 0) {
    throw new ApiError(422, 'Nenhum campo válido.')
  }
  return tenantRepository.updateMe(patch)
})
