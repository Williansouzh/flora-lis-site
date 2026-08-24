import 'server-only'
import { ApiError } from '@/lib/api/client'
import { apiBaselineMessages, isApiKey } from './api-baseline'
import { baselineMessages } from './baseline'
import { icuPlaceholders, placeholderDiff } from './icu'

/**
 * As validações que DEPENDEM do texto original.
 *
 * Vivem aqui, e não na API, porque o baseline vive no frontend — ver o
 * cabeçalho de `api/src/modules/i18n/translations.service.ts`. A API valida
 * o que pode saber sozinha; isto é o portão principal.
 */

/**
 * Devolve o texto do baseline, ou lança com o código que o painel traduz.
 *
 * A checagem de placeholders é a que mais importa: a LEITURA nunca lança, e o
 * fallback renderiza a chave — então uma mensagem com `{qty}` onde o original
 * diz `{count}` chegaria ao usuário como `{qty}` literal, sem nada avisar.
 */
export async function assertTranslatable(
  key: string,
  value: string,
): Promise<string> {
  const baseline = isApiKey(key)
    ? (await apiBaselineMessages())[key]
    : baselineMessages()[key]

  if (baseline === undefined) {
    throw new ApiError(422, 'I18N_UNKNOWN_KEY', 'Chave inexistente.', { key })
  }

  /*
   * O catálogo da API formata UMA tag: `<b>`. O do frontend aceita qualquer
   * nome, porque `t.rich()` mapeia a tag para um componente React escolhido
   * por quem chama; a API não tem esse mecanismo, e uma tag sem handler faz o
   * formatjs recusar a mensagem inteira — o e-mail sairia com os
   * `{placeholders}` literais. A API repete esta regra; aqui ela evita o
   * round-trip e dá a mensagem antes de quem edita perder o texto.
   */
  if (isApiKey(key)) {
    for (const tag of value.matchAll(/<([a-zA-Z][a-zA-Z0-9-]*)[^>]*>/g)) {
      if (tag[1] !== 'b') {
        throw new ApiError(
          422,
          'I18N_TAG_NOT_SUPPORTED',
          'Mensagens de e-mail só aceitam <b>.',
          { key, tag: tag[1] },
        )
      }
    }
  }

  try {
    icuPlaceholders(value)
  } catch {
    throw new ApiError(422, 'I18N_INVALID_ICU', 'ICU inválido.', { key })
  }

  const { missing, unexpected } = placeholderDiff(baseline, value)

  if (missing.length || unexpected.length) {
    throw new ApiError(
      422,
      'I18N_PLACEHOLDER_MISMATCH',
      'Placeholders divergem do texto original.',
      { key, missing: missing.join(', '), unexpected: unexpected.join(', ') },
    )
  }

  return baseline
}
