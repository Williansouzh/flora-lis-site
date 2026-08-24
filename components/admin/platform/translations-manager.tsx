'use client'

import { useMemo, useState } from 'react'
import useSWR from 'swr'
import { AlertTriangle, RotateCcw, Search } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { adminFetch } from '@/lib/api/admin-fetch'
import { placeholderDiff } from '@/lib/i18n/icu'
import { SUPPORTED_LOCALES, type Locale } from '@/types/i18n'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'

interface Entry {
  key: string
  baseline: string
  value: string | null
  stale: boolean
}

interface Payload {
  entries: Entry[]
  coverage: { translated: number; total: number }
}

const fetcher = (url: string) => adminFetch(url).then((r) => r.json())

/**
 * Painel de tradução do superadmin.
 *
 * Traduz chaves que JÁ EXISTEM no catálogo — nunca cria chaves novas. Criar
 * chave continua sendo ação de desenvolvedor, por PR: uma chave inventada aqui
 * não estaria no tipo `Messages`, nenhum `t()` a referenciaria e o gate de CI
 * não teria como verificá-la.
 */
export function TranslationsManager({ namespaces }: { namespaces: string[] }) {
  const t = useTranslations('admin.platform.translations')
  const tl = useTranslations('locales')

  const [locale, setLocale] = useState<Locale>('en-US')
  const [namespace, setNamespace] = useState('')
  const [search, setSearch] = useState('')
  const [onlyMissing, setOnlyMissing] = useState(false)
  const [onlyStale, setOnlyStale] = useState(false)

  const query = new URLSearchParams({ locale })
  if (namespace) query.set('namespace', namespace)
  const { data, mutate, isLoading } = useSWR<Payload>(
    `/api/admin/platform/translations?${query}`,
    fetcher,
  )

  const entries = useMemo(() => {
    const term = search.trim().toLowerCase()
    return (data?.entries ?? []).filter((entry) => {
      if (onlyMissing && entry.value !== null) return false
      if (onlyStale && !entry.stale) return false
      if (!term) return true
      return (
        entry.key.toLowerCase().includes(term) ||
        entry.baseline.toLowerCase().includes(term) ||
        (entry.value ?? '').toLowerCase().includes(term)
      )
    })
  }, [data, search, onlyMissing, onlyStale])

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-heading text-3xl text-bordo">{t('title')}</h1>
        <p className="mt-2 text-sm text-texto-suave">{t('description')}</p>
      </header>

      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs text-texto-suave">
          {t('language')}
          <NativeSelect
            value={locale}
            onChange={(event) => setLocale(event.target.value as Locale)}
            className="w-56"
          >
            {SUPPORTED_LOCALES.filter((code) => code !== 'pt-BR').map(
              (code) => (
                <option key={code} value={code}>
                  {tl(code)}
                </option>
              ),
            )}
          </NativeSelect>
        </label>

        <label className="flex flex-col gap-1 text-xs text-texto-suave">
          {t('namespace')}
          <NativeSelect
            value={namespace}
            onChange={(event) => setNamespace(event.target.value)}
            className="w-56"
          >
            <option value="">{t('allNamespaces')}</option>
            {namespaces.map((group) => (
              <option key={group} value={group}>
                {group}
              </option>
            ))}
          </NativeSelect>
        </label>

        <div className="relative min-w-64 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-texto-suave" />
          <Input
            aria-label={t('search')}
            placeholder={t('search')}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="pl-9"
          />
        </div>

        {data && (
          <span className="text-xs text-texto-suave">
            {t('coverage', {
              translated: data.coverage.translated,
              total: data.coverage.total,
            })}
          </span>
        )}
      </div>

      <div className="flex flex-wrap gap-4 text-xs text-texto-suave">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={onlyMissing}
            onChange={(event) => setOnlyMissing(event.target.checked)}
          />
          {t('onlyMissing')}
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={onlyStale}
            onChange={(event) => setOnlyStale(event.target.checked)}
          />
          {t('onlyStale')}
        </label>
      </div>

      {isLoading ? null : entries.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-texto-suave">
          {t('empty')}
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border">
          {entries.map((entry) => (
            <TranslationRow
              key={entry.key}
              entry={entry}
              locale={locale}
              onSaved={() => void mutate()}
            />
          ))}
        </ul>
      )}
    </div>
  )
}

function TranslationRow({
  entry,
  locale,
  onSaved,
}: {
  entry: Entry
  locale: Locale
  onSaved: () => void
}) {
  const t = useTranslations('admin.platform.translations')
  /* `api.` = frase de e-mail, e não de tela. Ver `lib/i18n/api-baseline.ts`. */
  const isEmailKey = entry.key.startsWith('api.')
  const [draft, setDraft] = useState(entry.value ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  /*
   * Aviso ANTES de enviar. O BFF rejeita de qualquer forma — esta é a mesma
   * checagem, adiantada, para quem está editando não descobrir o problema
   * depois de um round-trip. Não substitui a validação do servidor.
   */
  const warning = useMemo(() => {
    if (!draft.trim()) return null
    /*
     * O catálogo de e-mail formata UMA tag. As outras não têm handler, o
     * formatjs recusa a mensagem inteira, e o e-mail sai com os
     * `{placeholders}` crus. O BFF e a API repetem a regra; aqui ela aparece
     * antes de quem edita clicar em salvar.
     */
    if (isEmailKey && /<(?!\/?b>)[a-zA-Z]/.test(draft)) {
      return t('tagNotSupported')
    }
    try {
      const { missing, unexpected } = placeholderDiff(entry.baseline, draft)
      if (missing.length) {
        return t('placeholderMissing', { names: missing.join(', ') })
      }
      if (unexpected.length) {
        return t('placeholderUnexpected', { names: unexpected.join(', ') })
      }
    } catch {
      return t('icuInvalid')
    }
    return null
  }, [draft, entry.baseline, isEmailKey, t])

  const dirty = draft !== (entry.value ?? '')

  async function save() {
    setSaving(true)
    setError(null)
    const response = await adminFetch('/api/admin/platform/translations', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ locale, key: entry.key, value: draft }),
    })
    setSaving(false)
    if (!response.ok) return setError(t('saveFailed'))
    onSaved()
  }

  async function reset() {
    setSaving(true)
    await adminFetch(
      `/api/admin/platform/translations/${encodeURIComponent(locale)}/${encodeURIComponent(entry.key)}`,
      { method: 'DELETE' },
    )
    setSaving(false)
    setDraft('')
    onSaved()
  }

  return (
    <li className="grid gap-3 p-4 lg:grid-cols-[1fr_1fr_auto]">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          {isEmailKey && (
            <span className="shrink-0 rounded bg-bordo/10 px-1.5 py-0.5 text-[0.625rem] font-medium uppercase tracking-wide text-bordo">
              {t('emailBadge')}
            </span>
          )}
          <code className="min-w-0 truncate text-[0.6875rem] text-texto-suave">
            {entry.key}
          </code>
        </div>
        <p className="mt-1 text-sm text-foreground">{entry.baseline}</p>
        {entry.stale && (
          <p className="mt-2 flex items-start gap-1.5 text-xs text-amber-700">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
            {t('stale')}
          </p>
        )}
      </div>

      <div>
        <Textarea
          aria-label={t('translation')}
          rows={2}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={t('untranslated')}
        />
        {warning && <p className="mt-1 text-xs text-amber-700">{warning}</p>}
        {error && (
          <p role="alert" className="mt-1 text-xs text-destructive">
            {error}
          </p>
        )}
      </div>

      <div className="flex items-start gap-2">
        <Button size="sm" onClick={save} disabled={!dirty || saving}>
          {saving ? t('saving') : t('save')}
        </Button>
        {entry.value !== null && (
          <Button
            size="icon"
            variant="ghost"
            onClick={reset}
            disabled={saving}
            title={t('reset')}
            aria-label={t('reset')}
          >
            <RotateCcw className="size-4" />
          </Button>
        )}
      </div>
    </li>
  )
}
