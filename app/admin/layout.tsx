import type { ReactNode } from 'react'
import { getMessages } from 'next-intl/server'
import { NextIntlClientProvider } from 'next-intl'
import { pickMessages } from '@/lib/i18n/pick-messages'

/**
 * Provider de i18n para TODO o /admin.
 *
 * Existe porque `(dashboard)` não é o único grupo aqui: login, recuperação de
 * senha, loja suspensa, o wizard de primeiro acesso, o recibo e a prévia da
 * vitrine ficam fora dele. Um client component nessas rotas que chame
 * `useTranslations` sem provider acima não renderiza — lança — e a página vira
 * 500. Foi exatamente o que aconteceu com a tela de login.
 *
 * O recorte aqui é o MÍNIMO comum a essas telas; `(dashboard)/layout.tsx`
 * monta o seu próprio, mais amplo, para as telas do painel.
 */
export default async function AdminLayout({
  children,
}: {
  children: ReactNode
}) {
  const messages = pickMessages(await getMessages(), [
    'admin.auth',
    'admin.shell',
    'common',
    'errors',
  ])

  return (
    <NextIntlClientProvider messages={messages}>
      {children}
    </NextIntlClientProvider>
  )
}
