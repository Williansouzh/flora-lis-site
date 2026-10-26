import type { ReactNode } from 'react'
import { AdminMessages } from '@/components/admin/admin-messages'

/**
 * Mensagens desta tela. A lista é ABSOLUTA e o gate `i18n:messages:check`
 * verifica que ela cobre o que os client components daqui usam — ver
 * `AdminMessages`.
 */
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <AdminMessages
      namespaces={[
        'admin.appearance',
        'admin.products',
        'locales',
        'products',
        'storefront.footer',
        'storefront.header',
        'storefront.home',
        'storefront.nav',
        'storefront.pages.product',
        'theme',
      ]}
    >
      {children}
    </AdminMessages>
  )
}
