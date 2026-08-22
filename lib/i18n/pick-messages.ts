/**
 * Recorta do catálogo apenas os namespaces que os client components daquela
 * subárvore usam.
 *
 * É o que separa "i18n no servidor, de graça" de "catálogo inteiro no bundle".
 * Um Server Component resolve texto com `getTranslations` e não envia nada ao
 * cliente; um Client Component precisa das mensagens serializadas nas props do
 * provider — e aí só devem ir as que ele realmente usa.
 *
 * A vitrine tem ~17 KB de folga no budget de bundle. Passar o catálogo inteiro
 * para o provider consome essa folga sem ninguém perceber, porque o custo
 * aparece como "mensagens", não como código.
 *
 *   pickMessages(messages, ['admin.nav', 'common'])
 */
export function pickMessages(
  messages: Record<string, unknown>,
  namespaces: readonly string[],
): Record<string, unknown> {
  const picked: Record<string, unknown> = {}

  for (const namespace of namespaces) {
    const path = namespace.split('.')
    let source: unknown = messages
    let target = picked

    for (const [index, segment] of path.entries()) {
      if (typeof source !== 'object' || source === null) break
      source = (source as Record<string, unknown>)[segment]
      if (source === undefined) break

      if (index === path.length - 1) {
        target[segment] = source
      } else {
        target[segment] = (target[segment] as Record<string, unknown>) ?? {}
        target = target[segment] as Record<string, unknown>
      }
    }
  }

  return picked
}
