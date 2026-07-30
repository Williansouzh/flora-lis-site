import { NextResponse } from 'next/server'
import { fiscalRepository } from '@/lib/repositories/fiscal.repository.api'
import { readJson, withAdminSession } from '@/lib/api/route-helpers'

export const GET = withAdminSession(() => fiscalRepository.get())
export const PUT = withAdminSession(async ({ request }) => {
  const body = await readJson(request)
  const result = await fiscalRepository.save(body as Record<string, unknown>)
  return NextResponse.json(result)
})
