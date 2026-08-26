import type { ReactNode } from 'react'
import { getMessages } from 'next-intl/server'
import { NextIntlClientProvider } from 'next-intl'
import { pickMessages } from '@/lib/i18n/pick-messages'

/**
 * Provider de mensagens de UMA tela do painel.
 *
 * O catálogo inteiro tem ~216 KB. Mandar tudo para o cliente resolveria o
 * problema numa linha e estouraria o budget de bundle do painel sem aparecer
 * em lugar nenhum — o custo entra como "mensagens", não como código. Por isso
 * `(dashboard)/layout.tsx` recorta só o que a MOLDURA usa (a navegação, o
 * shell) e cada tela declara o que ela própria usa.
 *
 * ## O provider de dentro SUBSTITUI o de fora
 *
 * Não soma. Um `NextIntlClientProvider` aninhado com `messages` troca o
 * conjunto inteiro para a sua subárvore — foi exatamente assim que o painel
 * quebrou: `(dashboard)/layout.tsx` substituiu o provider de `/admin` e levou
 * junto `admin.shell`, que o de fora oferecia. Então a lista de cada tela é
 * ABSOLUTA: precisa citar tudo o que os client components daquela página usam,
 * e não só o que "falta".
 *
 * A moldura não é afetada — o shell e a navegação são renderizados pelo layout
 * de cima, fora desta subárvore, e continuam com o provider deles.
 *
 * O que acontece quando falta um namespace não é erro: o next-intl renderiza a
 * CHAVE CRUA. A tela responde 200, o typecheck passa, e o lojista lê
 * `admin.platform.title` no lugar do título. `i18n:messages:check` varre o
 * grafo de imports de cada página e falha quando a lista aqui não cobre o que
 * a tela usa.
 */

/**
 * Namespaces que qualquer tela recebe sem pedir.
 *
 * São ~2,8 KB somados e cobrem o texto que não pertence a nenhuma tela em
 * particular (rótulos de botão, mensagens de erro, validação de formulário) —
 * o tipo de chave que um componente novo usa sem que ninguém lembre de
 * acrescentá-la à lista da página.
 */
const BASE = ['common', 'errors', 'validation'] as const

export async function AdminMessages({
  namespaces,
  children,
}: {
  /** Tudo o que os client components DESTA tela usam. Ver acima: é absoluta. */
  namespaces: readonly string[]
  children: ReactNode
}) {
  const messages = pickMessages(await getMessages(), [...BASE, ...namespaces])

  return (
    <NextIntlClientProvider messages={messages}>
      {children}
    </NextIntlClientProvider>
  )
}
