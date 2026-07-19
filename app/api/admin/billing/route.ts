import { tenantRepository } from '@/lib/repositories'
import { withAdminSession } from '@/lib/api/route-helpers'

/** Situação do plano da loja (painel "Plano"). */
export const GET = withAdminSession(() => tenantRepository.billingStatus())

/** Inicia o upgrade para o plano Profissional (retorna URL do checkout MP). */
export const POST = withAdminSession(() => tenantRepository.upgrade())
