'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Banknote, LoaderCircle, Percent, Plus, Tag, Trash2, ToggleLeft, ToggleRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { FormField } from '@/components/ui/form-field'
import { FormSection, FormGrid, FormGridItem } from '@/components/ui/form-section'
import { RadioCardGroup } from '@/components/ui/radio-card-group'
import { InputCurrency } from '@/components/ui/input-currency'
import { InputPercent } from '@/components/ui/input-percent'
import { AdminPagination } from '@/components/admin/admin-pagination'
import { formatCurrency, formatDateShort, plural } from '@/lib/utils/format'
import { EmptyState } from '@/components/admin/empty-state'
import { couponSchema, type CouponFormValues } from '@/lib/validations/coupon'
import type { Coupon, PaginatedCoupons } from '@/lib/repositories/coupon.repository.api'
import { adminFetch } from '@/lib/api/admin-fetch'
import { useTranslations } from 'next-intl'

const fetcher = (url: string) => adminFetch(url).then((r) => r.json())
const PAGE_SIZE = 20

const EMPTY_FORM: CouponFormValues = {
  code: '',
  type: 'percent',
  value: 10,
  minOrder: 0,
  maxUses: null,
  expiresAt: null,
}

const TYPE_OPTIONS = [
  { value: 'percent', label: 'Percentual', description: 'Desconto em % sobre o total.', icon: Percent },
  { value: 'fixed', label: 'Valor fixo', description: 'Desconto em reais.', icon: Banknote },
]

/*
 * As três frases são ICU inteiras, e não concatenação com condicional. A
 * posição do trecho em ênfase e a ordem "economiza X em compras acima de Y"
 * mudam com o idioma; montar isso em pedaços prende a frase ao português.
 */
function CouponRulePreview({ type, value, minOrder, maxUses, expiresAt }: CouponFormValues) {
  const t = useTranslations('admin.coupons.preview')
  const hasMinOrder = Boolean(minOrder && minOrder > 0)
  return (
    <div className="rounded-lg border border-dashed border-border bg-creme/40 p-4 text-sm">
      <p className="text-foreground">
        {t.rich('savings', {
          discount:
            type === 'percent' ? `${value || 0}%` : formatCurrency(value || 0),
          condition: hasMinOrder ? 'min' : 'any',
          minOrder: formatCurrency(minOrder ?? 0),
          b: (chunks) => <strong className="text-vinho">{chunks}</strong>,
        })}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">
        {t('uses', { maxUses: maxUses ?? 0 })}
        {t('expiry', {
          hasExpiry: expiresAt ? 'yes' : 'no',
          date: expiresAt ? formatDateShort(expiresAt) : '',
        })}
      </p>
    </div>
  )
}

export function CouponsManager({ initial }: { initial: PaginatedCoupons }) {
  const t = useTranslations('admin.coupons')
  const [page, setPage] = useState(1)
  const { data, mutate } = useSWR<PaginatedCoupons>(
    `/api/admin/coupons?page=${page}&limit=${PAGE_SIZE}`,
    fetcher,
    { fallbackData: initial, keepPreviousData: true },
  )
  const coupons = data?.coupons ?? []
  const total = data?.total ?? 0
  const pages = data?.pages ?? 1

  const [showForm, setShowForm] = useState(false)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CouponFormValues>({
    resolver: zodResolver(couponSchema),
    defaultValues: EMPTY_FORM,
  })
  const watched = useWatch({ control })
  const type = useWatch({ control, name: 'type' })

  async function onSubmit(values: CouponFormValues) {
    setCreating(true)
    setError(null)
    try {
      const res = await adminFetch('/api/admin/coupons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...values, code: values.code.toUpperCase() }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.message ?? body.error ?? 'Erro ao criar cupom.')
      }
      reset(EMPTY_FORM)
      setShowForm(false)
      setPage(1)
      await mutate()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setCreating(false)
    }
  }

  async function toggleActive(c: Coupon) {
    await adminFetch(`/api/admin/coupons/${c.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: !c.isActive }),
    })
    await mutate()
  }

  async function remove(c: Coupon) {
    if (!confirm(t('delete_', { code: c.code }))) return
    await adminFetch(`/api/admin/coupons/${c.id}`, { method: 'DELETE' })
    await mutate()
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl text-bordo sm:text-3xl">{t('title')}</h1>
          <p className="text-texto-suave">
            {plural(total, 'cupom cadastrado', 'cupons cadastrados')}
          </p>
        </div>
        <Button onClick={() => setShowForm((v) => !v)} size="sm" className="w-full sm:w-auto">
          <Plus className="size-4" />
          {t('new')}
        </Button>
      </div>

      {showForm && (
        <FormSection title={t('create')}>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
            <FormField id="type" label={t('form.type')} required>
              <Controller
                control={control}
                name="type"
                render={({ field }) => (
                  <RadioCardGroup id="type" options={TYPE_OPTIONS} value={field.value} onChange={field.onChange} />
                )}
              />
            </FormField>

            <FormGrid>
              <FormGridItem span={4}>
                <FormField id="code" label={t('form.code')} required helper={t('form.codeHelper')} error={errors.code?.message}>
                  <Input
                    placeholder={t('form.codePlaceholder')}
                    {...register('code', {
                      onChange: (event) => {
                        event.target.value = event.target.value.toUpperCase()
                      },
                    })}
                  />
                </FormField>
              </FormGridItem>
              <FormGridItem span={4}>
                <FormField id="value" label={type === 'percent' ? 'Desconto (%)' : 'Desconto (R$)'} required error={errors.value?.message}>
                  <Controller
                    control={control}
                    name="value"
                    render={({ field }) =>
                      type === 'percent' ? (
                        <InputPercent value={field.value} onChange={(v) => field.onChange(v ?? 0)} onBlur={field.onBlur} />
                      ) : (
                        <InputCurrency value={field.value} onChange={(v) => field.onChange(v ?? 0)} onBlur={field.onBlur} />
                      )
                    }
                  />
                </FormField>
              </FormGridItem>
              <FormGridItem span={4}>
                <FormField id="minOrder" label={t('form.minOrder')} helper={t('form.minOrderHelper')} error={errors.minOrder?.message}>
                  <Controller
                    control={control}
                    name="minOrder"
                    render={({ field }) => (
                      <InputCurrency value={field.value} onChange={field.onChange} onBlur={field.onBlur} />
                    )}
                  />
                </FormField>
              </FormGridItem>
              <FormGridItem span={6}>
                <FormField id="maxUses" label={t('form.maxUses')} helper={t('form.maxUsesHelper')} error={errors.maxUses?.message}>
                  <Input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    placeholder={t('card.unlimited')}
                    {...register('maxUses', {
                      setValueAs: (v) => (v === '' || v == null ? null : Number(v)),
                    })}
                  />
                </FormField>
              </FormGridItem>
              <FormGridItem span={6}>
                <FormField id="expiresAt" label={t('form.expiresAt')} helper={t('form.expiresHelper')} error={errors.expiresAt?.message}>
                  <Input
                    type="datetime-local"
                    {...register('expiresAt', {
                      setValueAs: (v) => (v ? new Date(v).toISOString() : null),
                    })}
                  />
                </FormField>
              </FormGridItem>
            </FormGrid>

            <CouponRulePreview {...(watched as CouponFormValues)} />

            {error && (
              <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>
            )}
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button type="submit" disabled={creating}>
                {creating && <LoaderCircle className="size-4 animate-spin" />}
                {t('create')}
              </Button>
              <Button type="button" variant="outline" onClick={() => { setShowForm(false); reset(EMPTY_FORM) }}>
                {t('cancel')}
              </Button>
            </div>
          </form>
        </FormSection>
      )}

      {coupons.length === 0 ? (
        // Com o formulário aberto o estado vazio some: explicar "está vazio"
        // logo abaixo do formulário que preenche esse vazio é ruído.
        !showForm && (
          <EmptyState
            icon={Tag}
            title={t('empty.title')}
            description={t('empty.description')}
            action={
              <Button size="sm" onClick={() => setShowForm(true)}>
                {t('empty.action')}
              </Button>
            }
          />
        )
      ) : (
        <ul className="space-y-3">
          {coupons.map((c) => (
            <li
              key={c.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background px-4 py-4 sm:px-5"
            >
              <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-mono font-bold tracking-wider text-bordo">{c.code}</span>
                <Badge variant={c.isActive ? 'sucesso' : 'esgotado'}>
                  {c.isActive ? 'Ativo' : 'Inativo'}
                </Badge>
                <span className="text-sm text-texto-suave">
                  {c.type === 'percent'
                    ? `${c.value}% off`
                    : c.type === 'free_shipping'
                      ? t('card.freeShipping')
                      : `${formatCurrency(c.value)} off`}
                  {c.minOrder > 0 ? ` · mín. ${formatCurrency(c.minOrder)}` : ''}
                  {c.maxUses !== null ? ` · ${c.usedCount}/${c.maxUses} usos` : ` · ${c.usedCount} usos`}
                  {c.expiresAt ? ` · expira ${new Date(c.expiresAt).toLocaleDateString('pt-BR')}` : ''}
                </span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => toggleActive(c)}
                  className="inline-flex size-10 items-center justify-center rounded-md text-texto-suave hover:bg-muted hover:text-bordo"
                  title={c.isActive ? 'Desativar' : 'Ativar'}
                  aria-label={c.isActive ? `Desativar cupom ${c.code}` : `Ativar cupom ${c.code}`}
                >
                  {c.isActive ? <ToggleRight className="size-5 text-bordo" /> : <ToggleLeft className="size-5" />}
                </button>
                <button
                  type="button"
                  onClick={() => remove(c)}
                  className="inline-flex size-10 items-center justify-center rounded-md text-texto-suave hover:bg-destructive/10 hover:text-destructive"
                  title={t('delete')}
                  aria-label={`Excluir cupom ${c.code}`}
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <AdminPagination page={page} pages={pages} onPageChange={setPage} />
    </div>
  )
}
