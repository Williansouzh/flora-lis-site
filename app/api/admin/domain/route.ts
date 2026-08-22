import { NextResponse } from 'next/server'
import { ApiError } from '@/lib/api/client'
import { withAdminSession, readJson } from '@/lib/api/route-helpers'
import { tenantRepository } from '@/lib/repositories'

/** Estado e instruções de DNS do domínio próprio da loja. */
export const GET = withAdminSession(async () => tenantRepository.domainStatus())

/** Reivindica um domínio: devolve o TXT a publicar. Ainda não roteia tráfego. */
export const POST = withAdminSession(async ({ request }) => {
  const { domain } = (await readJson(request)) as { domain?: unknown }
  if (typeof domain !== 'string' || !domain.trim()) {
    throw new ApiError(400, 'VALIDATION_FAILED', 'Informe o domínio.')
  }
  return tenantRepository.requestDomain(domain.trim())
})

/** Remove o domínio próprio e volta ao subdomínio da plataforma. */
export const DELETE = withAdminSession(async () => {
  await tenantRepository.removeDomain()
  return new NextResponse(null, { status: 204 })
})
