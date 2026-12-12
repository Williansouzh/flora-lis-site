'use client'

import { useRef, useState, type PointerEvent } from 'react'
import { useTranslations } from 'next-intl'
import { ImagePlus, Pencil, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/select'
import { FormField } from '@/components/ui/form-field'
import { ToggleField } from '@/components/ui/toggle-field'
import { ImageUploadField } from '@/components/admin/image-upload-field'
import { GiftCardMessage } from '@/components/gift-card/gift-card-message'
import { caveat } from '@/components/gift-card/fonts'
import styles from '@/components/gift-card/gift-card.module.css'
import { cn } from '@/lib/utils'
import {
  DEFAULT_INK,
  DEFAULT_TEXT_BOX,
  GIFT_CARD_FINISHES,
  MAX_GIFT_CARD_TEMPLATES,
  STARTER_GIFT_CARD_TEMPLATES,
  giftCardBackImage,
  newGiftCardTemplateId,
  type GiftCardFinish,
  type GiftCardTemplate,
  type GiftCardTextBox,
} from '@/types/gift-card'

interface Props {
  templates: GiftCardTemplate[]
  onChange: (templates: GiftCardTemplate[]) => void
}

/**
 * Cadastro dos modelos de cartão da loja (Configurações → Cartão com mensagem).
 * Grava junto com o resto das configurações, no mesmo botão "Salvar".
 */
export function GiftCardTemplatesField({ templates, onChange }: Props) {
  const t = useTranslations('admin.settings.giftCard.templates')
  const [editing, setEditing] = useState<string | null>(null)
  const ids = templates.map((template) => template.id)
  const full = templates.length >= MAX_GIFT_CARD_TEMPLATES
  const missingStarters = STARTER_GIFT_CARD_TEMPLATES.filter((starter) => !ids.includes(starter.id))

  const update = (id: string, patch: Partial<GiftCardTemplate>) =>
    onChange(templates.map((template) => (template.id === id ? { ...template, ...patch } : template)))

  function add() {
    const id = newGiftCardTemplateId(ids)
    onChange([
      ...templates,
      {
        id,
        name: t('newName'),
        frontImage: '',
        backImage: '',
        finish: 'printed',
        textBox: DEFAULT_TEXT_BOX,
        inkColor: DEFAULT_INK.printed,
        widthMm: 100,
        heightMm: 140,
        active: true,
      },
    ])
    setEditing(id)
  }

  function remove(id: string) {
    onChange(templates.filter((template) => template.id !== id))
    if (editing === id) setEditing(null)
  }

  return (
    <div className={cn('flex flex-col gap-4', caveat.variable)}>
      <div className="flex flex-col gap-1">
        <h3 className="font-medium text-foreground">{t('title')}</h3>
        <p className="text-sm text-texto-suave">{t('help')}</p>
      </div>

      {templates.length === 0 && (
        <p className="rounded-lg border border-dashed border-border px-4 py-3 text-sm text-texto-suave">
          {t('empty')}
        </p>
      )}

      <ul className="flex flex-col gap-3">
        {templates.map((template) => (
          <li key={template.id} className="rounded-xl border border-border bg-card">
            <div className="flex items-center gap-3 p-3">
              <div
                className="w-12 shrink-0 overflow-hidden rounded-sm bg-muted"
                style={{ aspectRatio: `${template.widthMm} / ${template.heightMm}` }}
              >
                {template.frontImage ? (
                  // eslint-disable-next-line @next/next/no-img-element -- foto enviada pela loja
                  <img src={template.frontImage} alt="" className="size-full object-cover" />
                ) : (
                  <ImagePlus className="m-auto mt-3 size-5 text-texto-suave" aria-hidden />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-foreground">{template.name || '—'}</p>
                <p className="text-xs text-texto-suave">
                  {template.finish === 'printed' ? t('finishPrinted') : t('finishHandwritten')}
                  {' · '}
                  {template.active ? t('active') : t('inactive')}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-expanded={editing === template.id}
                onClick={() => setEditing(editing === template.id ? null : template.id)}
              >
                <Pencil className="size-4" aria-hidden />
                {editing === template.id ? t('done') : t('edit')}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`${t('remove')}: ${template.name}`}
                onClick={() => remove(template.id)}
              >
                <Trash2 className="size-4" aria-hidden />
              </Button>
            </div>
            {editing === template.id && (
              <TemplateEditor template={template} onChange={(patch) => update(template.id, patch)} />
            )}
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" onClick={add} disabled={full}>
          <Plus className="size-4" aria-hidden />
          {t('add')}
        </Button>
        {missingStarters.length > 0 && (
          <Button
            type="button"
            variant="ghost"
            disabled={full}
            onClick={() => onChange([...templates, ...missingStarters].slice(0, MAX_GIFT_CARD_TEMPLATES))}
          >
            {t('useStarters')}
          </Button>
        )}
        {full && <p className="text-xs text-texto-suave">{t('limit', { max: MAX_GIFT_CARD_TEMPLATES })}</p>}
      </div>
      {missingStarters.length > 0 && !full && (
        <p className="-mt-2 text-xs text-texto-suave">{t('startersHelp')}</p>
      )}
    </div>
  )
}

function TemplateEditor({
  template,
  onChange,
}: {
  template: GiftCardTemplate
  onChange: (patch: Partial<GiftCardTemplate>) => void
}) {
  const t = useTranslations('admin.settings.giftCard.templates')
  const field = (name: string) => `gift-card-${template.id}-${name}`
  const mm = (value: string, fallback: number) => {
    const parsed = Number.parseInt(value, 10)
    return Number.isNaN(parsed) ? fallback : Math.min(250, Math.max(50, parsed))
  }

  return (
    <div className="grid gap-6 border-t border-border p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,18rem)]">
      <div className="flex flex-col gap-4">
        <FormField id={field('name')} label={t('name')}>
          <Input
            id={field('name')}
            value={template.name}
            maxLength={40}
            onChange={(event) => onChange({ name: event.target.value })}
          />
        </FormField>
        <ImageUploadField
          label={t('front')}
          hint={t('frontHint')}
          value={template.frontImage}
          onChange={(frontImage) => onChange({ frontImage })}
        />
        <ImageUploadField
          label={t('back')}
          hint={t('backHint')}
          value={template.backImage}
          onChange={(backImage) => onChange({ backImage })}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField id={field('finish')} label={t('finish')}>
            <NativeSelect
              id={field('finish')}
              value={template.finish}
              onChange={(event) => {
                const finish = event.target.value as GiftCardFinish
                // Trocar o acabamento troca a tinta padrão, se a loja não escolheu outra.
                const keepInk = !GIFT_CARD_FINISHES.some((f) => DEFAULT_INK[f] === template.inkColor)
                onChange({ finish, inkColor: keepInk ? template.inkColor : DEFAULT_INK[finish] })
              }}
            >
              <option value="printed">{t('finishPrinted')}</option>
              <option value="handwritten">{t('finishHandwritten')}</option>
            </NativeSelect>
          </FormField>
          <FormField id={field('ink')} label={t('ink')}>
            <Input
              id={field('ink')}
              type="color"
              value={template.inkColor}
              className="h-10 w-20 p-1"
              onChange={(event) => onChange({ inkColor: event.target.value.toLowerCase() })}
            />
          </FormField>
          <FormField id={field('width')} label={t('width')}>
            <Input
              id={field('width')}
              type="number"
              min={50}
              max={250}
              value={template.widthMm}
              onChange={(event) => onChange({ widthMm: mm(event.target.value, template.widthMm) })}
            />
          </FormField>
          <FormField id={field('height')} label={t('height')}>
            <Input
              id={field('height')}
              type="number"
              min={50}
              max={250}
              value={template.heightMm}
              onChange={(event) => onChange({ heightMm: mm(event.target.value, template.heightMm) })}
            />
          </FormField>
        </div>
        <ToggleField
          id={field('active')}
          label={t('active')}
          checked={template.active}
          onCheckedChange={(active) => onChange({ active })}
        />
      </div>
      <TextBoxEditor template={template} onChange={(textBox) => onChange({ textBox })} />
    </div>
  )
}

const round = (value: number) => Math.round(value * 10) / 10
const clampPct = (value: number) => Math.min(100, Math.max(0, value))

/**
 * O verso do cartão com a mensagem de exemplo: arrastar sobre ele desenha a
 * área onde a mensagem cabe. Os campos numéricos abaixo fazem o mesmo pelo
 * teclado.
 */
function TextBoxEditor({
  template,
  onChange,
}: {
  template: GiftCardTemplate
  onChange: (textBox: GiftCardTextBox) => void
}) {
  const t = useTranslations('admin.settings.giftCard.templates')
  const origin = useRef<{ x: number; y: number } | null>(null)
  const [draft, setDraft] = useState<GiftCardTextBox | null>(null)
  const box = draft ?? template.textBox

  const point = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    return {
      x: clampPct(((event.clientX - rect.left) / rect.width) * 100),
      y: clampPct(((event.clientY - rect.top) / rect.height) * 100),
    }
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    origin.current = point(event)
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const start = origin.current
    if (!start) return
    const end = point(event)
    setDraft({
      x: Math.min(start.x, end.x),
      y: Math.min(start.y, end.y),
      w: Math.abs(end.x - start.x),
      h: Math.abs(end.y - start.y),
    })
  }

  function onPointerUp() {
    origin.current = null
    // Um clique sem arrastar (ou uma área minúscula) não apaga a área atual.
    if (draft && draft.w >= 10 && draft.h >= 10) {
      onChange({ x: round(draft.x), y: round(draft.y), w: round(draft.w), h: round(draft.h) })
    }
    setDraft(null)
  }

  const setNumber = (key: keyof GiftCardTextBox, value: string) => {
    const parsed = Number.parseFloat(value.replace(',', '.'))
    if (Number.isNaN(parsed)) return
    const next = { ...template.textBox, [key]: parsed }
    next.x = Math.min(90, Math.max(0, next.x))
    next.y = Math.min(90, Math.max(0, next.y))
    next.w = Math.min(100 - next.x, Math.max(10, next.w))
    next.h = Math.min(100 - next.y, Math.max(10, next.h))
    onChange({ x: round(next.x), y: round(next.y), w: round(next.w), h: round(next.h) })
  }

  return (
    <div className="flex flex-col gap-3">
      <div>
        <p className="text-sm font-medium text-foreground">{t('textArea')}</p>
        <p className="text-xs text-texto-suave">{t('textAreaHelp')}</p>
      </div>
      <div
        className="relative w-full cursor-crosshair touch-none select-none overflow-hidden rounded-sm shadow-sm"
        style={{
          aspectRatio: `${template.widthMm} / ${template.heightMm}`,
          backgroundImage: `url("${giftCardBackImage(template)}")`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <div className={styles.backContent} aria-hidden>
          <GiftCardMessage
            template={template}
            to={t('sampleTo')}
            message={t('sampleMessage')}
            from={t('sampleFrom')}
            labels={{ toLine: t.raw('toLine') as string, fromLine: t.raw('fromLine') as string }}
            still
          />
        </div>
        <div
          aria-hidden
          className="pointer-events-none absolute rounded-sm border-2 border-dashed border-vinho/70 bg-vinho/5"
          style={{ left: `${box.x}%`, top: `${box.y}%`, width: `${box.w}%`, height: `${box.h}%` }}
        />
      </div>
      <div className="grid grid-cols-4 gap-2">
        {(['x', 'y', 'w', 'h'] as const).map((key) => (
          <label key={key} className="flex flex-col gap-1 text-[0.7rem] text-texto-suave">
            {t(key)}
            <Input
              type="number"
              step={1}
              value={template.textBox[key]}
              onChange={(event) => setNumber(key, event.target.value)}
              className="h-9 px-2 text-sm"
            />
          </label>
        ))}
      </div>
      <Button type="button" variant="ghost" size="sm" className="self-start" onClick={() => onChange(DEFAULT_TEXT_BOX)}>
        {t('resetArea')}
      </Button>
    </div>
  )
}
