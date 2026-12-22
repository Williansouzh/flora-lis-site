'use client'

import { useState } from 'react'
import { Download, LoaderCircle } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { Input } from '@/components/ui/input'
import { adminFetch } from '@/lib/api/admin-fetch'

const ACTION =
  'inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-4 text-sm font-semibold hover:bg-creme disabled:opacity-60'

/** Fechamento do mês para a contabilidade: planilha das notas e zip com os XMLs. */
export function FiscalExport({ currentMonth }: { currentMonth: string }) {
  const t = useTranslations('admin.fiscal.export')
  const [month, setMonth] = useState(currentMonth)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function downloadXml() {
    setBusy(true)
    setError(null)
    try {
      const response = await adminFetch(`/api/admin/exports/fiscal-xml?month=${month}`)
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null
        setError(body?.error ?? t('failed'))
        return
      }
      const url = URL.createObjectURL(await response.blob())
      const link = document.createElement('a')
      link.href = url
      link.download = `notas-fiscais-${month}.zip`
      link.click()
      URL.revokeObjectURL(url)
    } catch {
      setError(t('failed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          type="month"
          aria-label={t('month')}
          value={month}
          max={currentMonth}
          onChange={(e) => setMonth(e.target.value || currentMonth)}
          className="h-11 w-auto"
        />
        <a href={`/api/admin/exports/fiscal?month=${month}`} className={ACTION}>
          {t('sheet')}
        </a>
        <button type="button" onClick={() => void downloadXml()} disabled={busy} className={ACTION}>
          {busy ? <LoaderCircle className="size-4 animate-spin" /> : <Download className="size-4" />}
          {t('xml')}
        </button>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  )
}
