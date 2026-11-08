'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { SmartImage } from '@/components/ui/smart-image'
import { GalleryHorizontal, LoaderCircle, Plus, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { adminFetch } from '@/lib/api/admin-fetch'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FormField } from '@/components/ui/form-field'
import { ImageUploadField } from '@/components/admin/image-upload-field'
import type { ShowcaseItem, ShowcaseItemInput } from '@/types/showcase'

interface FormState {
  storeName: string
  imageUrl: string
  mobileImageUrl: string
  url: string
  order: string
  active: boolean
}

function emptyForm(order: number): FormState {
  return { storeName: '', imageUrl: '', mobileImageUrl: '', url: '', order: String(order), active: true }
}

/**
 * Gestão (superadmin) das vitrines do carrossel da landing /plataforma.
 * Cada item = imagem + nome + link + ordem, com liga/desliga.
 */
export function ShowcaseManager({ initial }: { initial: ShowcaseItem[] }) {
  const ts = useTranslations('admin.showcase')
  const [items, setItems] = useState<ShowcaseItem[]>(initial)
  const [form, setForm] = useState<FormState>(emptyForm(initial.length))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function patch(p: Partial<FormState>) {
    setForm((f) => ({ ...f, ...p }))
  }

  async function create() {
    setError(null)
    if (form.storeName.trim().length < 2 || !form.imageUrl.trim()) {
      setError('Informe o nome e envie uma imagem.')
      return
    }
    setSaving(true)
    try {
      const payload: ShowcaseItemInput = {
        storeName: form.storeName.trim(),
        imageUrl: form.imageUrl,
        mobileImageUrl: form.mobileImageUrl,
        url: form.url.trim(),
        order: Number(form.order) || 0,
        active: form.active,
      }
      const res = await adminFetch('/api/admin/showcase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error ?? 'Erro ao salvar a vitrine.')
      setItems((list) => [...list, data.item as ShowcaseItem])
      setForm(emptyForm(items.length + 1))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro inesperado.')
    } finally {
      setSaving(false)
    }
  }

  async function toggleActive(item: ShowcaseItem) {
    const res = await adminFetch(`/api/admin/showcase/${item.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active: !item.active }),
    })
    if (res.ok) {
      const { item: updated } = await res.json()
      setItems((list) => list.map((i) => (i.id === item.id ? updated : i)))
    }
  }

  async function remove(id: string) {
    if (!confirm('Remover esta vitrine do carrossel?')) return
    const res = await adminFetch(`/api/admin/showcase/${id}`, { method: 'DELETE' })
    if (res.ok) setItems((list) => list.filter((i) => i.id !== id))
  }

  return (
    <section className="space-y-6">
      <header className="flex items-center gap-3">
        <GalleryHorizontal className="size-6 text-bordo" />
        <div>
          <h2 className="font-heading text-2xl text-bordo">{ts('title')}</h2>
          <p className="text-sm text-texto-suave">{ts('description')}</p>
        </div>
      </header>

      {items.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <li
              key={item.id}
              className="overflow-hidden rounded-xl border border-border bg-background"
            >
              <div className="relative aspect-[4/3] bg-secondary">
                <SmartImage
                  src={item.imageUrl}
                  alt={item.storeName}
                  fill
                  sizes="(max-width: 768px) 100vw, 33vw"
                  className={cn('object-cover', !item.active && 'opacity-40 grayscale')}
                />
              </div>
              <div className="flex items-center justify-between gap-2 p-3">
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
                  {item.storeName}
                </span>
                <div className="flex items-center gap-1">
                  <Button variant="ghost" size="sm" onClick={() => toggleActive(item)}>
                    {item.active ? 'No ar' : 'Oculto'}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => remove(item.id)}
                    aria-label={`Remover ${item.storeName}`}
                  >
                    <Trash2 className="size-4 text-destructive" />
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* Adicionar */}
      <div className="rounded-xl border border-dashed border-border p-5">
        <p className="mb-4 flex items-center gap-2 text-sm font-medium text-foreground">
          <Plus className="size-4" />{ts('add')}</p>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-4">
            <ImageUploadField
              label={ts('image')}
              hint={ts('imageHint')}
              value={form.imageUrl}
              onChange={(url) => patch({ imageUrl: url })}
            />
            <ImageUploadField
              label={ts('mobileImage')}
              hint={ts('mobileImageHint')}
              value={form.mobileImageUrl}
              onChange={(url) => patch({ mobileImageUrl: url })}
            />
          </div>
          <div className="space-y-4">
            <FormField id="sc-name" label={ts('storeName')}>
              <Input
                value={form.storeName}
                onChange={(e) => patch({ storeName: e.target.value })}
                placeholder={ts('storeNamePlaceholder')}
                maxLength={120}
              />
            </FormField>
            <FormField id="sc-url" label={ts('storeLink')} helper={ts('storeLinkHint')}>
              <Input
                value={form.url}
                onChange={(e) => patch({ url: e.target.value })}
                placeholder="https://jardim-secreto.floruna.com.br"
              />
            </FormField>
            <div className="w-28">
              <FormField id="sc-order" label={ts('order')}>
                <Input
                  type="number"
                  value={form.order}
                  onChange={(e) => patch({ order: e.target.value })}
                />
              </FormField>
            </div>
          </div>
        </div>
        {error && (
          <p role="alert" className="mt-3 text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="mt-4 flex justify-end">
          <Button onClick={create} disabled={saving}>
            {saving && <LoaderCircle className="size-4 animate-spin" />}
            Adicionar ao carrossel
          </Button>
        </div>
      </div>
    </section>
  )
}
