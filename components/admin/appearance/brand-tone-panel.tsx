'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { Check, Sparkles, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Modal } from '@/components/ui/modal'
import {
  ALL_BRAND_TONE_PARTS,
  BRAND_TONES,
  BRAND_TONE_DEFINITIONS,
  BRAND_TONE_PARTS,
  MOTION_LEVELS,
  type BrandTone,
  type BrandTonePart,
  type MotionLevel,
} from '@/types/brand-tone'
import {
} from '@/types/settings'
import { ORDER_FIELD_GROUPS } from '@/types/order-fields'

/**
 * Seção "Tom da marca": o seletor de preset por SEGMENTO de floricultura.
 *
 * Escolher um tom reescreve várias configurações de uma vez — por isso a
 * aplicação passa por um diálogo que mostra os valores concretos que vão
 * entrar e deixa DESMARCAR partes. Quem já acertou a paleta adota o tom pelas
 * animações e pelos textos sem perder as cores.
 */
export function BrandTonePanel({
  activeTone,
  motion,
  onApply,
  onMotionChange,
  onActivateSuggestedFields,
}: {
  activeTone?: BrandTone
  motion: MotionLevel
  onApply: (tone: BrandTone, parts: readonly BrandTonePart[]) => void
  onMotionChange: (motion: MotionLevel) => void
  onActivateSuggestedFields: (tone: BrandTone) => void
}) {
  const ta = useTranslations('admin.appearance')
  const tt = useTranslations('theme')
  const [pending, setPending] = useState<BrandTone | null>(null)

  return (
    <section className="space-y-4 rounded-xl border border-border bg-background p-6">
      <div>
        <h2 className="flex items-center gap-2 font-heading text-lg text-foreground">
          <Sparkles className="size-5 text-bordo" /> {ta('tone.title')}
        </h2>
        <p className="text-sm text-texto-suave">
          O jeito da sua loja falar e se mover. Escolha o tom do seu segmento —
          cores, tipografia, animações e textos se ajustam de uma vez, e você
          continua livre para mexer em cada campo depois.
        </p>
      </div>

      {/*
        `div` e não `ul`: isto é um grupo de rádio, não uma lista. Com
        `role="radiogroup"` num `<ul>`, a semântica de lista é substituída e os
        `<li>` ficam órfãos — o axe acusa `listitem` (sério), e a relação de
        posse do ARIA quebra de verdade, porque um radiogroup só pode possuir
        elementos `radio`. Mesmo padrão de `layout-picker-primitives.tsx`.
      */}
      <div
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
        role="radiogroup"
        aria-label={ta('tone.title')}
      >
        {BRAND_TONES.map((tone) => {
          const definition = BRAND_TONE_DEFINITIONS[tone]
          const active = activeTone === tone
          return (
            <button
              key={tone}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setPending(tone)}
              className={cn(
                'flex h-full w-full flex-col gap-2 rounded-lg border p-4 text-left transition-colors',
                active
                  ? 'border-vinho bg-rosa-suave/40'
                  : 'border-border hover:border-vinho/50',
              )}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="font-medium text-foreground">
                  {definition.label}
                </span>
                <span className="flex gap-1" aria-hidden>
                  {[
                    definition.colors.primaryColor,
                    definition.colors.accentColor,
                    definition.colors.backgroundColor,
                  ].map((color) => (
                    <span
                      key={color}
                      className="size-3.5 rounded-full border border-border"
                      style={{ background: color }}
                    />
                  ))}
                </span>
              </span>
              <span className="text-xs text-texto-suave">
                {definition.description}
              </span>
              <span className="mt-auto pt-1 text-[0.6875rem] uppercase tracking-wider text-bordo">
                {definition.segments}
              </span>
              {active && (
                <span className="text-[0.6875rem] font-medium text-green-700">{ta('tone.current')}</span>
              )}
            </button>
          )
        })}
      </div>

      {/*
        Animações ficam AQUI, e não escondidas dentro do preset: é a alavanca
        que uma floricultura funerária não pode errar, e ela precisa continuar
        ajustável sem trocar o tom inteiro.
      */}
      <MotionPicker value={motion} onChange={onMotionChange} />

      <ApplyToneDialog
        tone={pending}
        onCancel={() => setPending(null)}
        onConfirm={(parts, withFields) => {
          if (!pending) return
          onApply(pending, parts)
          if (withFields) onActivateSuggestedFields(pending)
          setPending(null)
        }}
      />
    </section>
  )
}

function MotionPicker({
  value,
  onChange,
}: {
  value: MotionLevel
  onChange: (motion: MotionLevel) => void
}) {
  const ta = useTranslations('admin.appearance')
  const tt = useTranslations('theme')
  return (
    <div className="rounded-lg border border-border p-4">
      <p className="text-sm font-medium text-foreground">{ta('tone.motion')}</p>
      <p className="mt-0.5 text-xs text-texto-suave">
        Vale para a vitrine inteira. Quem já pede menos movimento no próprio
        sistema continua atendido, seja qual for a opção.
      </p>
      <div
        className="mt-3 grid gap-2 sm:grid-cols-3"
        role="radiogroup"
        aria-label={ta('tone.motion')}
      >
        {MOTION_LEVELS.map((level) => {
          const selected = value === level
          return (
            <button
              key={level}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(level)}
              className={cn(
                'rounded-lg border p-3 text-left transition-colors',
                selected
                  ? 'border-vinho bg-rosa-suave/40'
                  : 'border-border hover:border-vinho/50',
              )}
            >
              <span className="block text-sm font-medium text-foreground">
                {tt(`motionLevel.${level}`)}
              </span>
              <span className="mt-0.5 block text-xs text-texto-suave">
                {tt(`motionLevelHint.${level}`)}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

/**
 * Confirmação de aplicar o tom. Mostra o que cada parte vai escrever e permite
 * desmarcar — preset como ponto de partida, não prisão.
 */
function ApplyToneDialog({
  tone,
  onCancel,
  onConfirm,
}: {
  tone: BrandTone | null
  onCancel: () => void
  onConfirm: (parts: readonly BrandTonePart[], withFields: boolean) => void
}) {
  const ta = useTranslations('admin.appearance')
  const tt = useTranslations('theme')
  const [parts, setParts] = useState<BrandTonePart[]>([...ALL_BRAND_TONE_PARTS])
  const [withFields, setWithFields] = useState(true)
  const definition = tone ? BRAND_TONE_DEFINITIONS[tone] : null

  function reset() {
    setParts([...ALL_BRAND_TONE_PARTS])
    setWithFields(true)
  }

  function toggle(part: BrandTonePart) {
    setParts((current) =>
      current.includes(part)
        ? current.filter((item) => item !== part)
        : [...current, part],
    )
  }

  /** Resumo de uma linha do que a parte escreve, com os valores concretos. */
  function summaryOf(part: BrandTonePart): string {
    if (!definition) return ''
    switch (part) {
      case 'colors':
        return `${definition.colors.primaryColor} · ${definition.colors.accentColor} · ${definition.colors.backgroundColor}`
      case 'typography':
        return `${tt(`fontPreset.${definition.typography.fontPreset}`)} · cantos ${tt(`cornerStyle.${definition.typography.cornerStyle}`).toLowerCase()}`
      case 'motion':
        return tt(`motionLevel.${definition.motion}`)
      case 'layout':
        return `${tt(`contentDensity.${definition.layout.contentDensity}`)} · banner ${tt(`heroStyle.${definition.layout.heroStyle}`)}`
      case 'texts':
        return 'Frase de marca, chamada final e barra de anúncio'
    }
  }

  return (
    <Modal
      open={Boolean(definition)}
      onClose={() => {
        reset()
        onCancel()
      }}
      title={definition ? `Aplicar o tom “${definition.label}”?` : ''}
    >
      {definition && (
        <div className="space-y-5">
          <p className="text-sm text-texto-suave">
            Marque o que o tom pode reescrever. Nada é salvo agora — você revê a
            tela e clica em &ldquo;Salvar aparência&rdquo;.
          </p>

          <ul className="space-y-2">
            {BRAND_TONE_PARTS.map((part) => {
              const checked = parts.includes(part)
              return (
                <li key={part}>
                  <label
                    className={cn(
                      'flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors',
                      checked ? 'border-vinho bg-rosa-suave/30' : 'border-border',
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggle(part)}
                      className="mt-0.5 size-4"
                    />
                    <span className="flex-1">
                      <span className="block text-sm font-medium text-foreground">
                        {tt(`brandTonePart.${part}`)}
                      </span>
                      <span className="mt-0.5 block text-xs text-texto-suave">
                        {summaryOf(part)}
                      </span>
                    </span>
                  </label>
                </li>
              )
            })}
          </ul>

          {definition.suggestedFields.length > 0 && (
            <label
              className={cn(
                'flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors',
                withFields ? 'border-vinho bg-rosa-suave/30' : 'border-border',
              )}
            >
              <input
                type="checkbox"
                checked={withFields}
                onChange={() => setWithFields((current) => !current)}
                className="mt-0.5 size-4"
              />
              <span className="flex-1">
                <span className="block text-sm font-medium text-foreground">{ta('tone.applyOrderFields')}</span>
                <span className="mt-0.5 block text-xs text-texto-suave">
                  {definition.suggestedFields
                    .map((key) => ORDER_FIELD_GROUPS[key].label)
                    .join(' · ')}
                  . Passam a aparecer no PDV e no checkout.
                </span>
              </span>
            </label>
          )}

          <p className="flex items-start gap-2 text-sm text-texto-suave">
            <Check className="mt-0.5 size-4 shrink-0 text-green-700" aria-hidden />
            <span>
              Continuam intactos: logo, favicon, banner, redes sociais, contato e
              os textos de comunicação que você já escreveu.
            </span>
          </p>

          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                reset()
                onCancel()
              }}
            >
              <X className="size-4" /> {ta('tone.cancel')}
            </Button>
            <Button
              type="button"
              onClick={() => {
                onConfirm(parts, withFields)
                reset()
              }}
            >{ta('tone.apply')}</Button>
          </div>
        </div>
      )}
    </Modal>
  )
}
