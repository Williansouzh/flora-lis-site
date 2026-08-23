import { redirect } from 'next/navigation'
import { getCurrentSession } from '@/lib/services/auth.service'
import { baselineNamespaces } from '@/lib/i18n/baseline'
import { TranslationsManager } from '@/components/admin/platform/translations-manager'

export const dynamic = 'force-dynamic'

/**
 * Painel de tradução — exclusivo do superadmin da plataforma.
 *
 * A lista de namespaces vem do baseline no SERVIDOR: é o catálogo em arquivo
 * que define quais chaves existem, e passá-la como prop evita mandar o
 * catálogo inteiro ao cliente só para montar um `<select>`.
 */
export default async function TranslationsPage() {
  const session = await getCurrentSession()
  if (session?.role !== 'superadmin') redirect('/admin/dashboard')

  return <TranslationsManager namespaces={baselineNamespaces()} />
}
