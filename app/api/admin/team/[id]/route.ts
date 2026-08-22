import { NextResponse } from 'next/server'
import { teamRepository } from '@/lib/repositories'
import { ApiError } from '@/lib/api/client'
import { readJson, withAdminSession } from '@/lib/api/route-helpers'

/** Atualiza papel e/ou senha de um membro (a API exige papel master). */
export const PATCH = withAdminSession<{ id: string }>(async ({ request, context }) => {
  const { id } = await context.params
  const { role, password } = (await readJson(request)) as Record<string, unknown>

  const patch: { role?: 'master' | 'gerente'; password?: string } = {}
  if (role === 'master' || role === 'gerente') patch.role = role
  if (typeof password === 'string' && password.length >= 8) patch.password = password
  if (Object.keys(patch).length === 0) {
    throw new ApiError(422, 'VALIDATION_FAILED', 'Nenhum campo válido.')
  }
  return teamRepository.update(id, patch)
})

/** Remove um membro (a API exige papel master). */
export const DELETE = withAdminSession<{ id: string }>(async ({ context }) => {
  const { id } = await context.params
  await teamRepository.remove(id)
  return new NextResponse(null, { status: 204 })
})
