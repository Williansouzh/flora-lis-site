import type { ReactElement, ReactNode } from 'react'
import { render, type RenderOptions } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import { DEFAULT_LOCALE, type Locale } from '@/types/i18n'
import ptBR from '@/messages/pt-BR'

/**
 * `render` do Testing Library com o provider de i18n já montado.
 *
 * Um client component que chama `useTranslations` sem o provider acima dele
 * não renderiza — lança. Em produção quem monta o provider é o layout; no
 * teste, é isto.
 *
 * O catálogo entra INTEIRO de propósito. No bundle o recorte importa (ver
 * `pickMessages`), mas num teste ele só esconderia erro: um componente que
 * pede uma chave fora do recorte do layout deve falhar no teste, não passar
 * porque o teste foi generoso.
 */
export function renderWithIntl(
  ui: ReactElement,
  { locale = DEFAULT_LOCALE, ...options }: RenderOptions & { locale?: Locale } = {},
) {
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <NextIntlClientProvider locale={locale} messages={ptBR}>
        {children}
      </NextIntlClientProvider>
    )
  }

  return render(ui, { wrapper: Wrapper, ...options })
}
