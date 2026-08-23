/* eslint-disable @next/next/no-img-element -- prévia usa o placeholder SVG
   same-origin do tema, servido direto como <img>. */
'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { Check, Store, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Modal } from '@/components/ui/modal'
import { NICHE_THEMES, type NicheThemeDefinition } from '@/lib/store-themes'
import { BRAND_TONE_DEFINITIONS } from '@/types/brand-tone'
import { ORDER_FIELD_GROUPS } from '@/types/order-fields'

/**
 * Galeria de temas por NICHO. Cada card veste a loja para um segmento inteiro:
 * estilo + tom da marca + textos + seções da home + os campos de pedido que
 * aquele segmento precisa.
 *
 * É a camada mais completa das três (template → tom → ajuste manual): o
 * caminho de um clique para quem sabe o que vende mas não quer configurar
 * nada. Depois de aplicado, tudo continua editável campo a campo.
 */
export function NicheThemesGallery({
  onApply,
}: {
  onApply: (theme: NicheThemeDefinition) => void
}) {
  const ta = useTranslations('admin.appearance')
  const tt = useTranslations('theme')
  const [pending, setPending] = useState<NicheThemeDefinition | null>(null)

  return (
    <section className="space-y-4 rounded-xl border border-border bg-background p-6">
      <div>
        <h2 className="flex items-center gap-2 font-heading text-lg text-foreground">
          <Store className="size-5 text-bordo" />{ta('niche.title')}</h2>
        <p className="text-sm text-texto-suave">
          Além das cores, trazem o tom de voz e as perguntas certas do pedido —
          já ajustados para o tipo de floricultura.
        </p>
      </div>

      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {NICHE_THEMES.map((theme) => (
          <li key={theme.id} className="overflow-hidden rounded-lg border border-border">
            <div
              className="relative aspect-[4/3] w-full"
              style={{ background: theme.style.backgroundColor }}
            >
              <img
                src={theme.heroImage}
                alt={`Prévia do tema ${theme.label}`}
                loading="lazy"
                className="absolute inset-0 h-full w-full object-cover"
              />
            </div>
            <div className="space-y-2 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-foreground">{theme.label}</span>
                <span className="flex gap-1" aria-hidden>
                  {[
                    theme.style.primaryColor,
                    theme.style.accentColor,
                    theme.style.backgroundColor,
                  ].map((color) => (
                    <span
                      key={color}
                      className="size-3 rounded-full border border-border"
                      style={{ background: color }}
                    />
                  ))}
                </span>
              </div>
              <p className="text-[0.6875rem] uppercase tracking-wider text-bordo">
                {theme.segment}
              </p>
              <p className="text-xs text-texto-suave">{theme.description}</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full"
                onClick={() => setPending(theme)}
              >{ta('niche.use')}</Button>
            </div>
          </li>
        ))}
      </ul>

      <ApplyNicheDialog
        theme={pending}
        onCancel={() => setPending(null)}
        onConfirm={() => {
          if (pending) onApply(pending)
          setPending(null)
        }}
      />
    </section>
  )
}

function ApplyNicheDialog({
  theme,
  onCancel,
  onConfirm,
}: {
  theme: NicheThemeDefinition | null
  onCancel: () => void
  onConfirm: () => void
}) {
  const ta = useTranslations('admin.appearance')
  const tt = useTranslations('theme')
  return (
    <Modal
      open={Boolean(theme)}
      onClose={onCancel}
      title={theme ? `Aplicar o tema “${theme.label}”?` : ''}
    >
      {theme && (
        <div className="space-y-5">
          <p className="text-sm text-texto-suave">
            {ta.rich('niche.replaces', { b: (chunks) => <strong className="text-foreground">{chunks}</strong> })} a sua
            configuração atual pelos valores abaixo. Nada é salvo agora — você
            revê a tela e clica em &ldquo;Salvar aparência&rdquo;.
          </p>

          <dl className="grid gap-x-6 gap-y-2 rounded-lg border border-border p-4 text-sm sm:grid-cols-2">
            <Row label={ta('niche.tone')}>
              {BRAND_TONE_DEFINITIONS[theme.brandTone].label}
            </Row>
            <Row label={ta('niche.motion')}>{tt(`motionLevel.${theme.style.motion}`)}</Row>
            <Row label={ta('niche.colors')}>
              <span className="font-mono text-xs text-texto-suave">
                {theme.style.primaryColor} · {theme.style.accentColor}
              </span>
            </Row>
            <Row label={ta('niche.grid')}>{ta('niche.gridColumns', { count: theme.style.productGridColumns })}</Row>
            <Row label={ta('niche.sections')}>
              {theme.homeSections.length} ligadas:{' '}
              <span className="text-texto-suave">
                {theme.homeSections
                  .slice(0, 4)
                  .map((key) => tt(`homeSection.${key}`))
                  .join(' · ')}
                {theme.homeSections.length > 4 ? '…' : ''}
              </span>
            </Row>
            <Row label={ta('niche.orderFields')}>
              {theme.orderFields.length > 0 ? (
                <span className="text-texto-suave">
                  {theme.orderFields
                    .map(
                      (field) =>
                        `${ORDER_FIELD_GROUPS[field.key].label}${field.required ? ' (obrigatório)' : ''}`,
                    )
                    .join(' · ')}
                </span>
              ) : (
                'Nenhum'
              )}
            </Row>
          </dl>

          {/*
            Aviso explícito sobre os campos: é a única parte deste tema que
            muda o formulário que o CLIENTE FINAL preenche. Trocar cor é
            reversível sem consequência; passar a exigir o nome do falecido no
            checkout, não.
          */}
          {theme.orderFields.length > 0 && (
            <p className="rounded-md bg-creme/70 px-3 py-2 text-sm text-foreground">
              Os campos acima passam a aparecer no checkout da loja e no PDV.
              Você pode desligar qualquer um deles em &ldquo;Campos do
              pedido&rdquo;.
            </p>
          )}

          <p className="flex items-start gap-2 text-sm text-texto-suave">
            <Check className="mt-0.5 size-4 shrink-0 text-green-700" aria-hidden />
            <span>
              Continuam intactos: logo, favicon, redes sociais, endereço,
              horários e contato.
            </span>
          </p>

          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" onClick={onCancel}>
              <X className="size-4" /> {ta('niche.cancel')}
            </Button>
            <Button type="button" onClick={onConfirm}>{ta('niche.apply')}</Button>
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
