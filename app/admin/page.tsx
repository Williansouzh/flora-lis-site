import { redirect } from 'next/navigation'
import { getCurrentSession } from '@/lib/services/auth.service'

export default async function AdminIndexPage() {
  const session = await getCurrentSession()
  redirect(session?.role === 'superadmin' ? '/admin/plataforma' : '/admin/dashboard')
}
