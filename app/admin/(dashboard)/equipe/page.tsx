import { redirect } from 'next/navigation'
import { getCurrentSession } from '@/lib/services/auth.service'
import { TeamManager } from '@/components/admin/team-manager'

export const dynamic = 'force-dynamic'

export default async function AdminTeamPage() {
  const session = await getCurrentSession()
  if (!session) redirect('/admin/login')

  return (
    <TeamManager
      currentUserId={session.sub}
      isMaster={session.role === 'master' || session.role === 'superadmin'}
    />
  )
}
