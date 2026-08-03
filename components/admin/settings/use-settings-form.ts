import { useState } from 'react'
import { adminFetch } from '@/lib/api/admin-fetch'
import type { AdminAppSettings } from '@/types/settings'
import { initialSettingsForm, settingsPayload, type SettingsFormState } from './settings-form-model'

export function useSettingsForm(settings: AdminAppSettings, revalidate: () => Promise<unknown>) {
  const [form, setForm] = useState(() => initialSettingsForm(settings))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  function patch(value: Partial<SettingsFormState>) {
    setForm((current) => ({ ...current, ...value }))
    setSuccess(false)
  }

  async function save() {
    const result = settingsPayload(form)
    if (!result.ok) {
      setError(result.error)
      return
    }
    setSaving(true); setError(null); setSuccess(false)
    try {
      const response = await adminFetch('/api/admin/settings', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(result.payload),
      })
      if (!response.ok) {
        const body = await response.json().catch(() => ({})) as { error?: string }
        throw new Error(body.error ?? 'Erro ao salvar configuração.')
      }
      await revalidate()
      setForm((current) => ({ ...current, mpToken: '', removeMpToken: false }))
      setSuccess(true)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Erro inesperado.')
    } finally {
      setSaving(false)
    }
  }
  return { form, patch, saving, error, success, save }
}
