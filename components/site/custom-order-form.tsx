'use client'

import { useMemo, useState } from 'react'
import type { CustomOrderLabels } from '@/lib/i18n/server-labels'
import {
  useController,
  useForm,
  useWatch,
  type Control,
  type UseFormRegisterReturn,
} from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Check, ChevronDown, ChevronUp, LoaderCircle, MessageCircle } from 'lucide-react'
import {
  customOrderRequestSchema,
  type CustomOrderRequestValues,
} from '@/lib/validations/custom-order'
import {
  CUSTOM_ORDER_BUDGET_RANGES,
  CUSTOM_ORDER_COLOR_PALETTES,
  CUSTOM_ORDER_CONTAINERS,
  CUSTOM_ORDER_FLOWER_PREFERENCES,
  CUSTOM_ORDER_OCCASIONS,
  CUSTOM_ORDER_RIBBON_PRESETS,
  CUSTOM_ORDER_SIZES,
  type CustomOrderColorPalette,
  type CustomOrderFlowerPreference,
  type CustomOrderRibbonPreset,
} from '@/types/custom-order'
import { stageThemeFor } from '@/lib/bouquet-stage-theme'
import { BouquetPreviewLazy } from '@/components/site/bouquet-3d/bouquet-preview-lazy'
import { RIBBON_COLORS } from '@/components/site/bouquet-3d/ribbons'
import type {
  BouquetFlower,
  BouquetState,
} from '@/components/site/bouquet-3d/scene'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { FieldError } from '@/components/ui/field-error'

const CHIP =
  'inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm transition-colors active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vinho'
const CHIP_ON = 'border-vinho bg-vinho text-creme'
const CHIP_OFF = 'border-border bg-card text-texto-suave hover:border-vinho/40'

/** Escolha única em chips: rádios de verdade, registrados no formulário. */
function ChipRadioGroup<T extends string>({
  name,
  options,
  labels,
  value,
  field,
  invalid,
  legend,
}: {
  name: string
  options: readonly T[]
  labels: Record<T, string>
  value: string | undefined
  field: UseFormRegisterReturn
  invalid?: boolean
  legend: string
}) {
  return (
    <fieldset
      className="flex min-w-0 flex-col gap-2"
      aria-invalid={invalid || undefined}
    >
      <legend className="mb-2 text-sm font-medium leading-none">
        {legend}
      </legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <label
            key={option}
            className={`${CHIP} cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-vinho ${
              value === option ? CHIP_ON : CHIP_OFF
            }`}
          >
            <input
              type="radio"
              value={option}
              className="sr-only"
              id={`${name}-${option}`}
              {...field}
            />
            {labels[option]}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** Cor do laço na prévia: sugestão escolhida, ou vinho para um texto livre. */
function ribbonColor(
  text: string | undefined,
  presets: Record<CustomOrderRibbonPreset, string>,
) {
  const t = (text ?? '').trim().toLowerCase()
  if (!t) return null
  const hit = CUSTOM_ORDER_RIBBON_PRESETS.find(
    (p) => presets[p].toLowerCase() === t,
  )
  return RIBBON_COLORS[hit ?? 'vinho']
}

const PREVIEW_FLOWERS = new Set<string>([
  'rosas',
  'girassois',
  'lirios',
  'orquideas',
  'hortensias',
])

function ChipToggleGroup<T extends string>({
  control,
  name,
  options,
  labels,
  thumbs,
}: {
  control: Control<CustomOrderRequestValues>
  name: 'colorPalette' | 'flowerPreferences'
  options: readonly T[]
  labels: Record<T, string>
  /** Miniatura (data URL) por opção, quando a prévia 3D já as desenhou. */
  thumbs?: Partial<Record<string, string>>
}) {
  const { field } = useController({ control, name })
  const value = (field.value as T[] | undefined) ?? []

  function toggle(option: T) {
    field.onChange(
      value.includes(option)
        ? value.filter((v) => v !== option)
        : [...value, option],
    )
  }

  return (
    <div className="flex flex-wrap gap-2" role="group">
      {options.map((option) => {
        const active = value.includes(option)
        const thumb = thumbs?.[option]
        return (
          <button
            key={option}
            type="button"
            aria-pressed={active}
            onClick={() => toggle(option)}
            className={`${CHIP} ${thumb ? 'ps-1.5' : ''} ${active ? CHIP_ON : CHIP_OFF}`}
          >
            {thumb && (
              // eslint-disable-next-line @next/next/no-img-element -- data URL desenhada no navegador
              <img
                src={thumb}
                alt=""
                width={32}
                height={32}
                className="size-8 rounded-full bg-[#efe6d8]"
              />
            )}
            {labels[option]}
          </button>
        )
      })}
    </div>
  )
}

export function CustomOrderForm({
  whatsappNumber,
  labels,
}: {
  whatsappNumber?: string
  /*
   * Rótulos resolvidos no SERVIDOR. Este formulário é client (react-hook-form),
   * e um hook de i18n aqui traria o runtime ICU de volta ao bundle da vitrine
   * — ver `lib/i18n/server-labels`.
   */
  labels: CustomOrderLabels
}) {
  const [done, setDone] = useState(false)
  const [previewCollapsed, setPreviewCollapsed] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const whatsapp = (whatsappNumber ?? '').replace(/\D/g, '')

  const [thumbs, setThumbs] = useState<Partial<Record<BouquetFlower, string>>>()

  const {
    register,
    control,
    setValue,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CustomOrderRequestValues>({
    resolver: zodResolver(customOrderRequestSchema),
    defaultValues: { colorPalette: [], flowerPreferences: [] },
  })
  const [
    containerType,
    size,
    colorPalette,
    flowerPreferences,
    ribbon,
    cardMessage,
  ] = useWatch({
    control,
    name: [
      'containerType',
      'size',
      'colorPalette',
      'flowerPreferences',
      'ribbon',
      'cardMessage',
    ],
  })
  // Antes de escolher, a prévia mostra uma cesta média: nunca um palco vazio.
  const preview: BouquetState = {
    container: containerType ?? 'cesta_vime',
    size: size ?? 'medio',
    flowers: (flowerPreferences ?? []).filter((f): f is BouquetFlower =>
      PREVIEW_FLOWERS.has(f),
    ),
    palettes: colorPalette ?? [],
    ribbon: ribbonColor(ribbon, labels.ribbonPreset),
    cardMessage: cardMessage ?? '',
  }

  const stageTheme = useMemo(
    () => stageThemeFor(colorPalette),
    [colorPalette],
  )

  async function onSubmit(values: CustomOrderRequestValues) {
    setServerError(null)
    try {
      const res = await fetch('/api/custom-orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...values,
          customerEmail: values.customerEmail || undefined,
          occasion: values.occasion || undefined,
          ribbon: values.ribbon || undefined,
          cardMessage: values.cardMessage || undefined,
          budgetRange: values.budgetRange || undefined,
          desiredDate: values.desiredDate || undefined,
          notes: values.notes || undefined,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setServerError(data.error ?? 'Não foi possível enviar sua solicitação.')
        return
      }
      setDone(true)
    } catch {
      setServerError('Erro de conexão. Tente novamente.')
    }
  }

  if (done) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-border bg-card p-8 text-center">
        <div className="flex size-12 items-center justify-center rounded-full bg-rosa-suave">
          <Check className="size-6 text-vinho" />
        </div>
        <p className="font-heading text-xl text-vinho">{labels.form.success}</p>
        <p className="max-w-md text-sm text-texto-suave">
          Nossa equipe vai montar um orçamento para a sua cesta e entra em
          contato pelo telefone informado em breve.
        </p>
        {whatsapp && (
          <a
            href={`https://wa.me/${whatsapp}`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 inline-flex items-center gap-2 text-sm font-medium text-musgo hover:underline"
          >
            <MessageCircle className="size-4" />
            Prefere adiantar pelo WhatsApp?
          </a>
        )}
      </div>
    )
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-12">
      <div className="flex min-w-0 flex-col gap-3 max-lg:contents lg:sticky lg:top-24">
        <div className="max-lg:sticky max-lg:top-[4.5rem] max-lg:z-10">
          {previewCollapsed ? (
            <button
              type="button"
              onClick={() => setPreviewCollapsed(false)}
              className="flex min-h-11 w-full items-center justify-between rounded-xl border border-border bg-card/95 px-4 text-sm font-medium text-vinho shadow-sm backdrop-blur lg:hidden"
            >
              <span>Mostrar prévia 3D</span>
              <ChevronDown className="size-4" />
            </button>
          ) : (
            <div className="relative">
              <BouquetPreviewLazy
                state={preview}
                labels={labels.preview}
                onThumbs={setThumbs}
                theme={stageTheme}
                className="max-lg:aspect-auto max-lg:h-[26svh] max-lg:min-h-[160px] max-lg:shadow-lg"
              />
              <button
                type="button"
                onClick={() => setPreviewCollapsed(true)}
                aria-label="Minimizar prévia 3D"
                className="absolute right-2.5 top-2.5 inline-flex min-h-9 items-center gap-1 rounded-full bg-background/85 px-3 text-xs font-medium text-foreground shadow-sm backdrop-blur lg:hidden"
              >
                <ChevronUp className="size-3.5" />
                Minimizar
              </button>
            </div>
          )}
        </div>
        <p className="text-[13px] leading-relaxed text-texto-suave">
          {labels.preview.note}
        </p>
      </div>
      <form
        onSubmit={handleSubmit(onSubmit)}
        className="flex min-w-0 flex-col gap-6 rounded-xl border border-border bg-card p-4 sm:p-6 md:p-8"
        noValidate
      >
        <div>
          <h3 className="font-heading text-2xl text-vinho">
            {labels.form.title}
          </h3>
          <p className="mt-1 text-sm text-texto-suave">
            Conte como você imagina e nós montamos um orçamento personalizado —
            sem compromisso.
          </p>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="co-occasion">{labels.form.occasion}</Label>
          <Select id="co-occasion" {...register('occasion')} defaultValue="">
            <option value="">{labels.form.occasionNone}</option>
            {CUSTOM_ORDER_OCCASIONS.map((o) => (
              <option key={o} value={o}>
                {labels.occasion[o]}
              </option>
            ))}
          </Select>
        </div>

        <div className="flex flex-col gap-1.5">
          <ChipRadioGroup
            name="co-container"
            legend={labels.form.container}
            options={CUSTOM_ORDER_CONTAINERS}
            labels={labels.container}
            value={containerType}
            field={register('containerType')}
            invalid={!!errors.containerType}
          />
          <FieldError message={errors.containerType?.message} />
        </div>

        <div className="flex flex-col gap-1.5">
          <ChipRadioGroup
            name="co-size"
            legend={labels.form.size}
            options={CUSTOM_ORDER_SIZES}
            labels={labels.size}
            value={size}
            field={register('size')}
            invalid={!!errors.size}
          />
          <FieldError message={errors.size?.message} />
        </div>

        <div className="flex flex-col gap-2">
          <Label>{labels.form.palette}</Label>
          <ChipToggleGroup<CustomOrderColorPalette>
            control={control}
            name="colorPalette"
            options={CUSTOM_ORDER_COLOR_PALETTES}
            labels={labels.colorPalette}
          />
        </div>

        <div className="flex flex-col gap-2">
          <Label>{labels.form.flowers}</Label>
          <ChipToggleGroup<CustomOrderFlowerPreference>
            control={control}
            name="flowerPreferences"
            options={CUSTOM_ORDER_FLOWER_PREFERENCES}
            labels={labels.flowerPreference}
            thumbs={thumbs}
          />
        </div>

        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="co-ribbon">{labels.form.ribbon}</Label>
            <div className="flex flex-wrap gap-1.5">
              {CUSTOM_ORDER_RIBBON_PRESETS.map((p) => {
                const name = labels.ribbonPreset[p]
                const on =
                  (ribbon ?? '').trim().toLowerCase() === name.toLowerCase()
                return (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={on}
                    onClick={() =>
                      setValue('ribbon', on ? '' : name, { shouldDirty: true })
                    }
                    className={`${CHIP} ps-2 ${on ? CHIP_ON : CHIP_OFF}`}
                  >
                    <span
                      aria-hidden="true"
                      className="size-4 rounded-full border border-black/10"
                      style={{ background: RIBBON_COLORS[p] }}
                    />
                    {name}
                  </button>
                )
              })}
            </div>
            <Input
              id="co-ribbon"
              placeholder={labels.form.ribbonPlaceholder}
              {...register('ribbon')}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="co-budget">{labels.form.budget}</Label>
            <Select id="co-budget" {...register('budgetRange')} defaultValue="">
              <option value="">{labels.form.budgetUnknown}</option>
              {CUSTOM_ORDER_BUDGET_RANGES.map((b) => (
                <option key={b} value={b}>
                  {labels.budget[b]}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="co-date">{labels.form.date}</Label>
          <Input id="co-date" type="date" {...register('desiredDate')} />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="co-card">{labels.form.cardMessage}</Label>
          <Textarea id="co-card" rows={2} {...register('cardMessage')} />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="co-notes">{labels.form.notes}</Label>
          <Textarea id="co-notes" rows={3} {...register('notes')} />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="co-name">{labels.form.name}</Label>
            <Input
              id="co-name"
              autoComplete="name"
              {...register('customerName')}
              aria-invalid={!!errors.customerName}
            />
            <FieldError message={errors.customerName?.message} />
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="co-phone">{labels.form.phone}</Label>
            <Input
              id="co-phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder={labels.form.phonePlaceholder}
              {...register('customerPhone')}
              aria-invalid={!!errors.customerPhone}
            />
            <FieldError message={errors.customerPhone?.message} />
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor="co-email">{labels.form.email}</Label>
          <Input
            id="co-email"
            type="email"
            autoComplete="email"
            {...register('customerEmail')}
            aria-invalid={!!errors.customerEmail}
          />
          <FieldError message={errors.customerEmail?.message} />
        </div>

        {serverError && (
          <p role="alert" className="text-sm text-destructive">
            {serverError}
          </p>
        )}

        <Button type="submit" disabled={isSubmitting} className="w-full">
          {isSubmitting && <LoaderCircle className="size-4 animate-spin" />}
          Pedir orçamento
        </Button>
      </form>
    </div>
  )
}
