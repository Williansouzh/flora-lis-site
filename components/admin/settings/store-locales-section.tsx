'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { adminFetch } from '@/lib/api/admin-fetch'
import { FormSection } from '@/components/ui/form-section'
import { localeSegment } from '@/lib/i18n/locale-path'
import { SUPPORTED_LOCALES, type Locale, type StoreLocales } from '@/types/i18n'

/**
 * Em que idiomas a VITRINE atende.
 *
 * Não confundir com o idioma do painel, que é por pessoa (ver
 * `MyLocaleSection`): este é da loja, e é o que decide se o seletor aparece
 * para o cliente, quais prefixos de URL existem e quais `hreflang` a página
 * declara.
 *
 * Sem esta tela o recurso ficava inalcançável: toda loja nasce com um idioma
 * só, e o seletor da vitrine some por desenho nesse caso — o botão existia no
 * código e nunca aparecia para ninguém.
 */
export function StoreLocalesSection({ current }: { current: StoreLocales }) {
  const t = useTranslations('admin.settings.storeLocales')
  const tl = useTranslations('locales')
  const router = useRouter()

  const [selected, setSelected] = useState<Locale[]>(current.supported)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  /*
   * O idioma padrão não é editável aqui. Ele é o que a URL sem prefixo
   * responde, então desmarcá-lo produziria uma loja cuja home não está entre
   * os idiomas que ela declara oferecer. A API o reacrescenta de qualquer
   * forma; travar a caixa evita que a tela minta sobre isso.
   */
  const others = SUPPORTED_LOCALES.filter((code) => code !== current.default)

  async function toggle(code: Locale, on: boolean) {
    const next = on
      ? [...selected, code]
      : selected.filter((item) => item !== code)

    const previous = selected
    setSelected(next)
    setError(null)

    const response = await adminFetch('/api/admin/store-locales', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ locales: next }),
    })

    if (!response.ok) {
      setSelected(previous)
      return setError(t('failed'))
    }
    /*
     * A vitrine resolve o texto no SERVIDOR e o header do painel mostra o
     * estado atual — sem o refresh, o lojista salvaria e a tela continuaria
     * mostrando o valor antigo.
     */
    startTransition(() => router.refresh())
  }

  const example = `/${localeSegment(others[0] ?? 'en-US')}/produtos`

  return (
    <FormSection title={t('title')} description={t('hint', { example })}>
      <div className="flex flex-col gap-4">
        <div>
          <p className="text-sm font-medium text-foreground">{t('default')}</p>
          <p className="mt-1 text-sm text-texto-suave">{tl(current.default)}</p>
          <p className="mt-1 text-xs text-texto-suave">{t('defaultHint')}</p>
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-medium text-foreground">
            {t('others')}
          </legend>
          {others.map((code) => (
            <label key={code} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={selected.includes(code)}
                disabled={pending}
                onChange={(event) => void toggle(code, event.target.checked)}
              />
              {tl(code)}
            </label>
          ))}
        </fieldset>

        {selected.length < 2 ? (
          <p className="text-xs text-texto-suave">
            {t('monolingual', { language: tl(current.default) })}
          </p>
        ) : (
          <p className="text-xs text-amber-700">{t('untranslatedWarning')}</p>
        )}

        {error && (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        )}
      </div>
    </FormSection>
  )
}
