import { tenantRepository } from '@/lib/repositories'
import { ApiError } from '@/lib/api/client'
import { readJson, withAdminSession } from '@/lib/api/route-helpers'
import type { StoreProfile } from '@/types/settings'

/** Dados da loja atual (plano, limites, onboarding) para o painel. */
export const GET = withAdminSession(() => tenantRepository.me())

/**
 * Atualiza a própria loja (nome e conclusão do onboarding).
 *
 * `customDomain` NÃO entra aqui: o domínio próprio exige prova de posse por
 * DNS e tem fluxo dedicado em `/api/admin/domain` (reivindicar → verificar).
 */
export const PATCH = withAdminSession(async ({ request }) => {
  const { name, onboardingCompleted, profile } = (await readJson(
    request,
  )) as Record<string, unknown>

  const patch: Parameters<typeof tenantRepository.updateMe>[0] = {}
  if (typeof name === 'string') patch.name = name
  if (typeof onboardingCompleted === 'boolean') patch.onboardingCompleted = onboardingCompleted
  // Validação profunda do perfil (enums, tamanho) é do DTO da API.
  if (typeof profile === 'object' && profile !== null) {
    patch.profile = profile as StoreProfile
  }
  if (Object.keys(patch).length === 0) {
    throw new ApiError(422, 'VALIDATION_FAILED', 'Nenhum campo válido.')
  }
  return tenantRepository.updateMe(patch)
})
