'use client'

import { useEffect, useRef, useState } from 'react'
import type { UseFormWatch, UseFormReset } from 'react-hook-form'

const INTERVAL_MS = 30_000

/**
 * Rascunho silencioso em `localStorage`. Salva a cada 30s se algo mudou desde
 * o último save — não a cada tecla, e sem indicador intrusivo (só a hora do
 * último save, exposta em `savedAt` para o formulário mostrar em texto
 * pequeno). `key` deve ser estável e única por formulário (ex.: inclui o id
 * do produto em edição, para não misturar rascunhos de registros diferentes).
 */
export function useFormAutosave<T extends Record<string, unknown>>(
  key: string,
  watch: UseFormWatch<T>,
  enabled = true,
) {
  const [savedAt, setSavedAt] = useState<Date | null>(null)
  const lastSerialized = useRef<string>('')

  useEffect(() => {
    if (!enabled) return
    const interval = window.setInterval(() => {
      const values = watch()
      const serialized = JSON.stringify(values)
      if (serialized === lastSerialized.current) return
      lastSerialized.current = serialized
      window.localStorage.setItem(key, serialized)
      setSavedAt(new Date())
    }, INTERVAL_MS)
    return () => window.clearInterval(interval)
  }, [key, watch, enabled])

  function clearDraft() {
    window.localStorage.removeItem(key)
    setSavedAt(null)
  }

  return { savedAt, clearDraft }
}

/** Lê um rascunho salvo, se existir e for um JSON válido. */
export function readDraft<T>(key: string): T | null {
  if (typeof window === 'undefined') return null
  const raw = window.localStorage.getItem(key)
  if (!raw) return null
  try {
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}

/** Aplica um rascunho lido com `readDraft` ao formulário via `reset`. */
export function applyDraft<T extends Record<string, unknown>>(
  draft: T,
  reset: UseFormReset<T>,
) {
  reset(draft)
}
