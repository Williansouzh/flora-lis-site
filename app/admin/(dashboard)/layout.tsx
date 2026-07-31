import type { ReactNode } from 'react'
import { redirect } from 'next/navigation'
import { getCurrentSession } from '@/lib/services/auth.service'
import { tenantRepository } from '@/lib/repositories'
import { AdminShell } from '@/components/admin/admin-shell'
import { ApiError } from '@/lib/api/client'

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

  return (
    <AdminShell
      userName={session.name}
      isSuperAdmin={session.role === 'superadmin'}
      isMaster={session.role === 'master' || session.role === 'superadmin'}
      isCaixa={session.role === 'caixa'}
      impersonating={Boolean(session.impersonatedBy)}
      planLimits={tenant?.limits}
    >
      {children}
    </AdminShell>
  )
}
