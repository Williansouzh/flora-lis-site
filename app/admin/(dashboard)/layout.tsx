import type { ReactNode } from 'react'
import { redirect } from 'next/navigation'
import { getCurrentSession } from '@/lib/services/auth.service'
import { tenantRepository } from '@/lib/repositories'
import { AdminShell } from '@/components/admin/admin-shell'

export default async function AdminLayout({
  children,
}: {
  children: ReactNode
}) {
  const session = await getCurrentSession()
  if (!session) {
    redirect('/admin/login')
  }

  // Primeiro acesso do master: leva ao wizard de configuração inicial (fora
  // deste layout, então sem risco de loop). Só o master conclui o onboarding;
  // superadmin e gerente seguem direto para não travarem no que não podem salvar.
  if (session.role === 'master') {
    const tenant = await tenantRepository.me()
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
    >
      {children}
    </AdminShell>
  )
}
