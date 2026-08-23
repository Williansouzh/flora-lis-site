/* eslint-disable @next/next/no-img-element -- prévia usa o placeholder SVG
   same-origin do template, servido direto como <img>. */
'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { Check, LayoutTemplate, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Modal } from '@/components/ui/modal'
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
  const ta = useTranslations('admin.appearance')
  const tt = useTranslations('theme')
  const [pending, setPending] = useState<ThemePreset | null>(null)

  function confirm() {
    if (!pending) return
    onApply(pending)
    setPending(null)
  }

  return (
    <section className="rounded-xl border border-border bg-background p-6 space-y-4">
      <div>
        <h2 className="flex items-center gap-2 font-heading text-lg text-foreground">
          <LayoutTemplate className="size-5 text-bordo" />{ta('templates.title')}</h2>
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
                  onClick={() => setPending(id)}
                >{ta('templates.use')}</Button>
              </div>
            </li>
          )
        })}
      </ul>

      <ApplyTemplateDialog
        preset={pending}
        onCancel={() => setPending(null)}
        onConfirm={confirm}
      />
    </section>
  )
}

/**
 * Confirmação de aplicar template. Era um `window.confirm` com um parágrafo —
 * que descrevia a troca em abstrato ("substitui as cores e os textos"). Aqui o
 * lojista vê os valores concretos que vão entrar e o que fica intacto, que é a
 * informação de que ele precisa para decidir.
 */
function ApplyTemplateDialog({
  preset,
  onCancel,
  onConfirm,
}: {
  preset: ThemePreset | null
  onCancel: () => void
  onConfirm: () => void
}) {
  const ta = useTranslations('admin.appearance')
  const tt = useTranslations('theme')
  const t = preset ? THEME_PRESET_DEFINITIONS[preset] : null

  return (
    <Modal
      open={Boolean(t)}
      onClose={onCancel}
      title={t ? `Aplicar o template “${t.label}”?` : ''}
    >
      {t && (
        <div className="space-y-5">
          <p className="text-sm text-texto-suave">
            {ta.rich('templates.replaces', { b: (chunks) => <strong className="text-foreground">{chunks}</strong> })} a sua
            configuração atual pelos valores abaixo. Nada é salvo agora — você
            revê a tela e clica em &ldquo;Salvar aparência&rdquo;.
          </p>

          <div className="space-y-2 rounded-lg border border-border p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-bordo">{ta('templates.changes')}</p>
            <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
              <Row label={ta('templates.colors')}>
                <span className="inline-flex items-center gap-1.5">
                  {[
                    t.bundle.primaryColor,
                    t.bundle.accentColor,
                    t.bundle.backgroundColor,
                  ].map((c) => (
                    <span
                      key={c}
                      className="size-3.5 rounded-full border border-border"
                      style={{ background: c }}
                    />
                  ))}
                  <span className="font-mono text-xs text-texto-suave">
                    {t.bundle.primaryColor}
                  </span>
                </span>
              </Row>
              <Row label={ta('templates.fonts')}>{tt(`fontPreset.${t.bundle.fontPreset}`)}</Row>
              <Row label={ta('templates.hero')}>{tt(`heroStyle.${t.bundle.heroStyle}`)}</Row>
              <Row label={ta('templates.grid')}>{t.bundle.productGridColumns} colunas</Row>
              <Row label={ta('templates.homeTexts')}>{ta('templates.textsScope')}</Row>
              <Row label={ta('templates.sections')}>
                {t.homeSections.length} ligadas, nesta ordem:{' '}
                <span className="text-texto-suave">
                  {t.homeSections
                    .slice(0, 4)
                    .map((k) => tt(`homeSection.${k}`))
                    .join(' · ')}
                  {t.homeSections.length > 4 ? '…' : ''}
                </span>
              </Row>
            </dl>
          </div>

          <p className="flex items-start gap-2 text-sm text-texto-suave">
            <Check className="mt-0.5 size-4 shrink-0 text-green-700" aria-hidden />
            <span>
              Continuam intactos: logo, favicon, redes sociais, endereço,
              horários e contato.
            </span>
          </p>

          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" onClick={onCancel}>
              <X className="size-4" /> {ta('templates.cancel')}
            </Button>
            <Button type="button" onClick={onConfirm}>{ta('templates.apply')}</Button>
          </div>
        </div>
      )}
    </Modal>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  const ta = useTranslations('admin.appearance')
  const tt = useTranslations('theme')
  return (
    <div>
      <dt className="text-xs text-texto-suave">{label}</dt>
      <dd className="text-foreground">{children}</dd>
    </div>
  )
}
