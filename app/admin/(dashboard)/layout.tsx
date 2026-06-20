import type { ReactNode } from 'react'
import { redirect } from 'next/navigation'
import { getCurrentSession } from '@/lib/services/auth.service'
import { AdminNav } from '@/components/admin/admin-nav'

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
    <div className="flex min-h-screen bg-creme">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r border-border bg-background p-4 md:flex">
        <AdminNav userName={session.name} />
      </aside>
      <main className="flex-1 p-4 md:p-8">{children}</main>
    </div>
  )
}
