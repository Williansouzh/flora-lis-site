import { revalidateTag } from 'next/cache'
import { withAdminSession } from '@/lib/api/route-helpers'
import { tenantRepository } from '@/lib/repositories'
import { getTenantHost, storeTag } from '@/lib/api/public-cache'

/** Checklist de pré-voo + estado de publicação da loja. */
export const GET = withAdminSession(async () => tenantRepository.goLiveStatus())

/** Publica a loja (a API recusa se o pré-voo obrigatório não estiver cumprido). */
export const POST = withAdminSession(async () => {
  const status = await tenantRepository.publish()
  // A vitrine lê `live` do cache por tenant — invalida para sair do "em
  // preparação" na primeira visita, sem esperar o TTL.
  revalidateTag(storeTag(await getTenantHost()), 'max')
  return status
})

/** Despublica a loja (volta a rascunho). */
export const DELETE = withAdminSession(async () => {
  const status = await tenantRepository.unpublish()
  revalidateTag(storeTag(await getTenantHost()), 'max')
  return status
})
