import { redirect } from 'next/navigation'
import { getCurrentSession } from '@/lib/services/auth.service'
import { apiBaselineMessages } from '@/lib/i18n/api-baseline'
import { baselineNamespaces } from '@/lib/i18n/baseline'
import { TranslationsManager } from '@/components/admin/platform/translations-manager'

export const dynamic = 'force-dynamic'

/**
 * Painel de tradução — exclusivo do superadmin da plataforma.
 *
 * A lista de namespaces vem do baseline no SERVIDOR: são os catálogos que
 * definem quais chaves existem, e passá-la como prop evita mandar o catálogo
 * inteiro ao cliente só para montar um `<select>`.
 *
 * São duas fontes: `messages/`, em arquivo, e o catálogo de e-mail da API,
 * buscado por HTTP porque vive na imagem dela.
 */
export default async function TranslationsPage() {
  const session = await getCurrentSession()
  if (session?.role !== 'superadmin') redirect('/admin/dashboard')

  const apiKeys = Object.keys(await apiBaselineMessages())
  return <TranslationsManager namespaces={baselineNamespaces(apiKeys)} />
}
