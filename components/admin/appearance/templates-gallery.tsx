/* eslint-disable @next/next/no-img-element -- prévia usa o placeholder SVG
   same-origin do template, servido direto como <img>. */
import { LayoutTemplate } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  THEME_PRESET_DEFINITIONS,
  THEME_PRESETS,
  type ThemePreset,
} from '@/types/settings'

/**
 * Galeria de templates prontos: cada card veste a loja inteira de uma vez
 * (cores + textos da home + foto de banner + layout de seções). A foto é um
 * placeholder on-brand, substituível pela foto da própria loja.
 */
export function TemplatesGallery({
  onApply,
}: {
  onApply: (id: ThemePreset) => void
}) {
  function handleApply(id: ThemePreset) {
    const t = THEME_PRESET_DEFINITIONS[id]
    if (
      window.confirm(
        `Aplicar o template "${t.label}"? Isto substitui as cores, os textos da ` +
          `home, a foto do banner e o layout das seções. Seu logo, redes e ` +
          `contato ficam intactos — e você revê tudo antes de salvar.`,
      )
    ) {
      onApply(id)
    }
  }

  return (
    <section className="rounded-xl border border-border bg-background p-6 space-y-4">
      <div>
        <h2 className="flex items-center gap-2 font-heading text-lg text-foreground">
          <LayoutTemplate className="size-5 text-bordo" /> Templates prontos
        </h2>
        <p className="text-sm text-texto-suave">
          Vista a loja inteira de uma vez — cores, textos, banner e seções. A foto
          do banner é um exemplo: troque pela sua na seção &ldquo;Banner
          principal&rdquo;.
        </p>
      </div>

      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {THEME_PRESETS.map((id) => {
          const t = THEME_PRESET_DEFINITIONS[id]
          return (
            <li
              key={id}
              className="overflow-hidden rounded-lg border border-border"
            >
              <div
                className="relative aspect-[4/3] w-full"
                style={{ background: t.bundle.backgroundColor }}
              >
                {/* Placeholder SVG same-origin — não passa pelo next/image. */}
                <img
                  src={t.heroImage}
                  alt={`Prévia do template ${t.label}`}
                  loading="lazy"
                  className="absolute inset-0 h-full w-full object-cover"
                />
              </div>
              <div className="space-y-2 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-foreground">{t.label}</span>
                  <span className="flex gap-1">
                    {[
                      t.bundle.primaryColor,
                      t.bundle.accentColor,
                      t.bundle.backgroundColor,
                    ].map((c) => (
                      <span
                        key={c}
                        className="size-3 rounded-full border border-border"
                        style={{ background: c }}
                      />
                    ))}
                  </span>
                </div>
                <p className="text-xs text-texto-suave">{t.description}</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full"
                  onClick={() => handleApply(id)}
                >
                  Usar este template
                </Button>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
