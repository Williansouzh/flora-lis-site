import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { ShieldCheck } from 'lucide-react'
import { getCurrentSession } from '@/lib/services/auth.service'
import { SubjectTools } from '@/components/admin/privacy/subject-tools'
import { AdminPageHeader } from '@/components/admin/admin-page-header'

export const dynamic = 'force-dynamic'

/**
 * LGPD — direitos do titular. Ferramentas para o proprietário atender
 * solicitações de acesso e exclusão de clientes SEM conta (checkout convidado).
 * Clientes com conta usam o self-service em /conta.
 */
export default async function AdminPrivacyPage() {
  const tp = await getTranslations('admin.shell.pages.privacy')
  const session = await getCurrentSession()
  if (!session) redirect('/admin/login')
  if (session.role !== 'master' && session.role !== 'superadmin') {
    redirect('/admin/dashboard')
  }

  return (
    <div className="space-y-8">
      <AdminPageHeader title={tp('title')} description="Atenda pedidos de acesso e exclusão de dados dos seus clientes." />

      <SubjectTools />
    </div>
  )
}
