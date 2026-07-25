import { redirect } from 'next/navigation'
import { getCurrentSession } from '@/lib/services/auth.service'
import { tenantRepository } from '@/lib/repositories'
import { OnboardingWizard } from '@/components/admin/onboarding/onboarding-wizard'

export const dynamic = 'force-dynamic'

/**
 * Wizard de primeiro acesso (fora do shell do painel, em tela cheia). Só o
 * master configura a loja; superadmin e demais papéis vão direto ao dashboard.
 * Se o onboarding já foi concluído, não faz sentido reabrir aqui.
 */
export default async function OnboardingPage() {
  const session = await getCurrentSession()
  if (!session) redirect('/admin/login')
  if (session.role !== 'master') redirect('/admin/dashboard')

  const tenant = await tenantRepository.me()
  if (tenant.onboardingCompleted) redirect('/admin/dashboard')

  return (
    <OnboardingWizard
      storeName={tenant.name}
      initialProfile={tenant.profile}
      aiCopyEnabled={tenant.aiCopyEnabled}
    />
  )
}
