import { teamRepository } from '@/lib/repositories'
import { ApiError } from '@/lib/api/client'
import { readJson, withAdminSession } from '@/lib/api/route-helpers'

/** Troca a própria senha (qualquer admin, exige a senha atual). */
export const PATCH = withAdminSession(async ({ request }) => {
  const { currentPassword, newPassword } = (await readJson(request)) as Record<
    string,
    unknown
  >
  if (
    typeof currentPassword !== 'string' ||
    typeof newPassword !== 'string' ||
    newPassword.length < 8
  ) {
    throw new ApiError(422, 'VALIDATION_FAILED', 'A nova senha deve ter no mínimo 8 caracteres.')
  }
  await teamRepository.changeMyPassword(currentPassword, newPassword)
  return { ok: true }
})
