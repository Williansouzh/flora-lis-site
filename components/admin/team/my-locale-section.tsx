'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { adminFetch } from '@/lib/api/admin-fetch'
import { FormSection } from '@/components/ui/form-section'
import { NativeSelect } from '@/components/ui/select'
import { SUPPORTED_LOCALES, type Locale } from '@/types/i18n'

/**
 * Idioma do painel para o próprio operador.
 *
 * A preferência é POR PESSOA, e não por loja: um lojista americano pode gerir
 * uma floricultura brasileira, e a vitrine dela continua em português — são
 * eixos separados (ADR-0004).
 *
 * `router.refresh()` depois de salvar porque o texto é resolvido no SERVIDOR:
 * sem isso a página só trocaria de idioma na próxima navegação.
 */
export function MyLocaleSection({ current }: { current: Locale | null }) {
  const t = useTranslations('admin.team.myLocale')
  const tl = useTranslations('locales')
  const router = useRouter()
  const [value, setValue] = useState<string>(current ?? '')
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  async function change(next: string) {
    setValue(next)
    setError(null)
    const response = await adminFetch('/api/admin/me/locale', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ locale: next || null }),
    })
    if (!response.ok) {
      setValue(current ?? '')
      return setError(t('failed'))
    }
    startTransition(() => router.refresh())
  }

  return (
    <FormSection title={t('title')} description={t('hint')}>
      <label className="flex max-w-xs flex-col gap-1 text-xs text-texto-suave">
        {t('label')}
        <NativeSelect
          value={value}
          disabled={pending}
          onChange={(event) => void change(event.target.value)}
        >
          <option value="">{t('auto')}</option>
          {SUPPORTED_LOCALES.map((code) => (
            <option key={code} value={code}>
              {tl(code)}
            </option>
          ))}
        </NativeSelect>
      </label>
      {error && (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {error}
        </p>
      )}
    </FormSection>
  )
}
