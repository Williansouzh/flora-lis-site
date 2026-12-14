import type { ReactNode } from 'react'
import { redirect } from 'next/navigation'
import { getCurrentSession } from '@/lib/services/auth.service'
import { tenantRepository } from '@/lib/repositories'
import { AdminShell } from '@/components/admin/admin-shell'
import { PLATFORM_NAME } from '@/lib/platform-host'
import { ApiError } from '@/lib/api/client'
import { getMessages } from 'next-intl/server'
import { NextIntlClientProvider } from 'next-intl'
import { pickMessages } from '@/lib/i18n/pick-messages'

export default async function AdminLayout({
  children,
}: {
  children: ReactNode
}) {
  const session = await getCurrentSession()
  if (!session) {
    redirect('/admin/login')
  }

  // Valida a disponibilidade para todo usuário de loja. Isso também impede
  // que uma sessão criada antes da suspensão chegue a uma página e vire 500.
  // O superadmin da plataforma não pertence a um tenant e não faz esta leitura.
  let tenant = null
  if (session.role !== 'superadmin') {
    try {
      tenant = await tenantRepository.me()
    } catch (error) {
      if (error instanceof ApiError && error.status === 403) {
        redirect('/admin/loja-suspensa')
      }
      // Sessão que a API não aceita mais (loja removida, sessão de outra loja
      // neste host ou revogada): sai pelo handler que apaga o cookie, em vez
      // de virar 500 ou voltar ao dashboard pela página de login.
      if (error instanceof ApiError && error.status === 401) {
        redirect('/admin/sessao-expirada')
      }
      throw error
    }
  }

  // Primeiro acesso do master: leva ao wizard de configuração inicial (fora
  // deste layout, então sem risco de loop). Só o master conclui o onboarding.
  if (session.role === 'master' && tenant) {
    if (!tenant.onboardingCompleted) {
      redirect('/admin/comecar')
    }
  }

  /*
   * Só os namespaces que os client components DESTA subárvore usam. Mandar o
   * catálogo inteiro seria invisível no código e visível no bundle — ver
   * `pickMessages`.
   */
  const messages = pickMessages(await getMessages(), [
    'admin.nav',
    'admin.shell',
    'admin.products',
    'common',
    'orders',
    'products',
  ])

  return (
    <NextIntlClientProvider messages={messages}>
      <AdminShell
        userName={session.name}
        storeName={tenant?.name ?? PLATFORM_NAME}
        isSuperAdmin={session.role === 'superadmin'}
        isMaster={session.role === 'master' || session.role === 'superadmin'}
        isCaixa={session.role === 'caixa'}
        impersonating={Boolean(session.impersonatedBy)}
        hasStore={Boolean(tenant)}
        planLimits={tenant?.limits}
      >
        {children}
      </AdminShell>
    </NextIntlClientProvider>
  )
}
