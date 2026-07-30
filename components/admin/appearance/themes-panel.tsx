'use client'

import { useState } from 'react'
import { LoaderCircle, Plus, Trash2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  THEME_PRESET_DEFINITIONS,
  THEME_PRESETS,
  themeStyleOf,
  type SavedTheme,
  type StoreTheme,
  type ThemeStyle,
} from '@/types/settings'
import { ThemePreviewCard } from './theme-preview-card'

/** Compara os campos de estilo dados entre dois temas. */
function styleMatches(a: ThemeStyle, b: ThemeStyle, keys: (keyof ThemeStyle)[]): boolean {
  return keys.every((k) => a[k] === b[k])
}

const PRESET_KEYS: (keyof ThemeStyle)[] = [
  'primaryColor',
  'accentColor',
  'backgroundColor',
  'fontPreset',
  'cornerStyle',
  'heroStyle',
  'productGridColumns',
  'headerLogoPosition',
  'headerStyle',
  'productCardStyle',
  'contentDensity',
]

/** Estilo de um preset como ThemeStyle (bundle + announcementBg do tema atual). */
function presetStyle(
  bundle: (typeof THEME_PRESET_DEFINITIONS)[keyof typeof THEME_PRESET_DEFINITIONS]['bundle'],
  announcementBg: string,
): ThemeStyle {
  // `themeStyleOf` completa as alavancas de layout ausentes no bundle do preset
  // (ex.: proporção de imagem, cabeçalho fixo) com o default histórico.
  return themeStyleOf({ ...bundle, announcementBg })
}

export function ThemesPanel({
  theme,
  savedThemes,
  onApply,
  onSave,
  onDelete,
}: {
  theme: StoreTheme
  savedThemes: SavedTheme[]
  onApply: (style: ThemeStyle) => void
  onSave: (name: string) => Promise<boolean>
  onDelete: (id: string) => Promise<boolean>
}) {
  const current = themeStyleOf(theme)
  const [naming, setNaming] = useState(false)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)

  async function confirmSave() {
    if (name.trim().length < 1) return
    setBusy(true)
    const ok = await onSave(name.trim())
    setBusy(false)
    if (ok) {
      setName('')
      setNaming(false)
    }
  }

  return (
    <section className="rounded-xl border border-border bg-background p-6 space-y-6">
      <div>
        <h2 className="font-heading text-lg text-foreground">Temas prontos</h2>
        <p className="text-xs text-texto-suave">
          Aplique um visual curado com um clique. Ajusta cores, fonte, cantos e
          banner — seu logo e textos continuam iguais.
        </p>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {THEME_PRESETS.map((key) => {
            const def = THEME_PRESET_DEFINITIONS[key]
            const style = presetStyle(def.bundle, theme.announcementBg)
            return (
              <ThemePreviewCard
                key={key}
                style={style}
                label={def.label}
                selected={styleMatches(current, style, PRESET_KEYS)}
                onClick={() => onApply(style)}
              />
            )
          })}
        </div>
      </div>

      <div className="border-t border-border pt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-heading text-lg text-foreground">Meus temas</h2>
            <p className="text-xs text-texto-suave">
              Salve a combinação atual para reaplicar quando quiser.
            </p>
          </div>
          {!naming && (
            <Button variant="outline" size="sm" onClick={() => setNaming(true)}>
              <Plus className="size-4" /> Salvar tema atual
            </Button>
          )}
        </div>

        {naming && (
          <div className="mt-3 flex items-center gap-2">
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nome do tema (ex.: Verão)"
              maxLength={60}
              autoFocus
              onKeyDown={(e) => e.key === 'Enter' && confirmSave()}
              className="max-w-xs"
            />
            <Button size="sm" onClick={confirmSave} disabled={busy || !name.trim()}>
              {busy && <LoaderCircle className="size-4 animate-spin" />}
              Salvar
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setNaming(false)
                setName('')
              }}
              aria-label="Cancelar"
            >
              <X className="size-4" />
            </Button>
          </div>
        )}

        {savedThemes.length === 0 ? (
          /*
            Estado vazio que ensina em vez de constatar. "Nenhum tema salvo"
            não diz para que serve a lista — o caso de uso real é trocar a cara
            da loja entre campanhas sem reconfigurar tudo à mão.
          */
          <div className="mt-4 rounded-lg border border-dashed border-border px-4 py-6 text-center">
            <p className="text-sm text-foreground">
              Salve combinações de cores e fontes para trocar entre campanhas
            </p>
            <p className="mx-auto mt-1 max-w-md text-xs text-texto-suave">
              Monte o visual de Dia das Mães, salve como &ldquo;Mães&rdquo; e volte
              ao de sempre com um clique quando a data passar.
            </p>
            {!naming && (
              <Button
                variant="outline"
                size="sm"
                className="mt-4"
                onClick={() => setNaming(true)}
              >
                <Plus className="size-4" /> Salvar o visual atual
              </Button>
            )}
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {savedThemes.map((t) => (
              <div key={t.id} className="relative">
                <ThemePreviewCard
                  style={t.style}
                  label={t.name}
                  selected={styleMatches(current, t.style, Object.keys(current) as (keyof ThemeStyle)[])}
                  onClick={() => onApply(t.style)}
                />
                <button
                  type="button"
                  onClick={() => onDelete(t.id)}
                  aria-label={`Remover ${t.name}`}
                  className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-background/90 text-destructive shadow-sm ring-1 ring-border hover:bg-background"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
