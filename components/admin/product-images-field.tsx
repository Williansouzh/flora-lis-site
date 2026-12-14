'use client'

import { useEffect, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { ArrowLeft, ArrowRight, LoaderCircle, Scissors, Star, UploadCloud, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { FieldError } from '@/components/ui/field-error'
import { adminFetch } from '@/lib/api/admin-fetch'

interface ProductImagesFieldProps {
  value: string[]
  onChange: (urls: string[]) => void
  /** Teto de fotos do plano da loja (a API também valida). */
  maxImages: number
  error?: string
}

/**
 * Galeria de imagens do produto: upload de várias fotos, reordenação e
 * remoção. A primeira foto é a capa (usada nos cards e no carrinho).
 */
export function ProductImagesField({
  value,
  onChange,
  maxImages,
  error,
}: ProductImagesFieldProps) {
  const tx = useTranslations('admin.products')
  const inputRef = useRef<HTMLInputElement>(null)
  const cutoutInputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [cutting, setCutting] = useState(false)
  // O recorte depende de um serviço opcional: o botão só aparece se estiver ligado.
  const [cutoutEnabled, setCutoutEnabled] = useState(false)

  useEffect(() => {
    let alive = true
    adminFetch('/api/admin/upload/cutout')
      .then((res) => (res.ok ? res.json() : { enabled: false }))
      .then((data) => alive && setCutoutEnabled(Boolean(data.enabled)))
      .catch(() => alive && setCutoutEnabled(false))
    return () => {
      alive = false
    }
  }, [])
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [urlInput, setUrlInput] = useState('')

  const isFull = value.length >= maxImages

  async function handleFiles(files: FileList) {
    setUploadError(null)
    const room = maxImages - value.length
    if (room <= 0) return

    setUploading(true)
    try {
      const picked = Array.from(files).slice(0, room)
      const uploaded: string[] = []
      for (const file of picked) {
        const body = new FormData()
        body.append('file', file)
        const res = await adminFetch('/api/admin/upload', { method: 'POST', body })
        const data = await res.json()
        if (!res.ok) {
          setUploadError(data.error ?? 'Falha no upload da imagem.')
          break
        }
        uploaded.push(data.url)
      }
      if (uploaded.length > 0) onChange([...value, ...uploaded])
      if (files.length > room) {
        setUploadError(`Seu plano permite até ${maxImages} fotos por produto.`)
      }
    } catch {
      setUploadError('Erro de conexão ao enviar a imagem.')
    } finally {
      setUploading(false)
    }
  }

  async function handleCutout(file: File) {
    setUploadError(null)
    if (value.length >= maxImages) return
    setCutting(true)
    try {
      const body = new FormData()
      body.append('file', file)
      const res = await adminFetch('/api/admin/upload/cutout', { method: 'POST', body })
      const data = await res.json()
      if (!res.ok) {
        setUploadError(data.error ?? tx('images.cutoutError'))
        return
      }
      onChange([...value, data.url])
    } catch {
      setUploadError('Erro de conexão ao enviar a imagem.')
    } finally {
      setCutting(false)
    }
  }

  function move(index: number, delta: -1 | 1) {
    const target = index + delta
    if (target < 0 || target >= value.length) return
    const next = [...value]
    ;[next[index], next[target]] = [next[target], next[index]]
    onChange(next)
  }

  function remove(index: number) {
    onChange(value.filter((_, i) => i !== index))
  }

  function addUrl() {
    const url = urlInput.trim()
    if (!url || isFull) return
    onChange([...value, url])
    setUrlInput('')
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <Label>{tx('images.title')}</Label>
        <span className="text-xs text-muted-foreground">
          {value.length} de {maxImages}
        </span>
      </div>
      <p className="text-xs text-muted-foreground">{tx('images.firstIsCover')}<strong>capa</strong> — aparece no catálogo e no carrinho.
      </p>

      {value.length > 0 && (
        <ul className="flex flex-wrap gap-3">
          {value.map((url, index) => (
            <li key={`${url}-${index}`} className="relative">
              {/* Preview: <img> simples — a URL pode ser de qualquer origem. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={url}
                alt={`Foto ${index + 1} do produto`}
                className="size-28 rounded-md border border-border object-cover"
              />
              {index === 0 && (
                <span className="absolute left-1 top-1 flex items-center gap-1 rounded-full bg-vinho px-2 py-0.5 text-[0.65rem] font-medium text-primary-foreground">
                  <Star className="size-2.5" />{tx('images.cover')}</span>
              )}
              <div className="mt-1 flex items-center justify-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => move(index, -1)}
                  disabled={index === 0}
                  aria-label={`Mover foto ${index + 1} para a esquerda`}
                >
                  <ArrowLeft className="size-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => move(index, 1)}
                  disabled={index === value.length - 1}
                  aria-label={`Mover foto ${index + 1} para a direita`}
                >
                  <ArrowRight className="size-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => remove(index)}
                  aria-label={`Remover foto ${index + 1}`}
                >
                  <X className="size-3.5 text-destructive" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <input
          ref={inputRef}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) void handleFiles(e.target.files)
            e.target.value = '' // permite reenviar o mesmo arquivo
          }}
        />
        <Button
          type="button"
          variant="outline"
          disabled={uploading || isFull}
          onClick={() => inputRef.current?.click()}
        >
          {uploading ? (
            <LoaderCircle className="size-4 animate-spin" />
          ) : (
            <UploadCloud className="size-4" />
          )}
          {value.length === 0 ? 'Enviar fotos' : 'Adicionar fotos'}
        </Button>
        <span className="text-xs text-muted-foreground">{tx('images.formats')}</span>
      </div>

      {cutoutEnabled && (
        <div className="flex flex-wrap items-center gap-3">
          <input
            ref={cutoutInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) void handleCutout(file)
              e.target.value = ''
            }}
          />
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            disabled={cutting || uploading || isFull}
            onClick={() => cutoutInputRef.current?.click()}
          >
            {cutting ? (
              <LoaderCircle className="size-4 animate-spin" />
            ) : (
              <Scissors className="size-4" />
            )}
            {cutting ? tx('images.cutoutBusy') : tx('images.cutoutButton')}
          </Button>
          <span className="text-xs text-muted-foreground">{tx('images.cutoutHint')}</span>
        </div>
      )}

      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <Label htmlFor="image-url" className="text-xs text-muted-foreground">
            ou informe uma URL
          </Label>
          <Input
            id="image-url"
            placeholder={tx('images.placeholder')}
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                addUrl()
              }
            }}
            disabled={isFull}
          />
        </div>
        <Button type="button" variant="outline" className="h-11 shrink-0" onClick={addUrl} disabled={isFull || !urlInput.trim()}>{tx('images.add')}</Button>
      </div>

      {isFull && (
        <p className="text-xs text-texto-suave">
          Limite do seu plano atingido ({maxImages} fotos). Remova uma foto para
          adicionar outra.
        </p>
      )}
      {uploadError && (
        <p role="alert" className="text-sm text-destructive">
          {uploadError}
        </p>
      )}
      <FieldError message={error} />
    </div>
  )
}
