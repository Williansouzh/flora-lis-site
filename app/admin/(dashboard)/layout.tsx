import type { ReactNode } from 'react'
import { redirect } from 'next/navigation'
import { getCurrentSession } from '@/lib/services/auth.service'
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

  return (
    <AdminShell
      userName={session.name}
      isSuperAdmin={session.role === 'superadmin'}
      isMaster={session.role === 'master' || session.role === 'superadmin'}
    >
      {children}
    </AdminShell>
  )
}
