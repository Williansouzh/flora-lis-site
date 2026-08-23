'use client'

import { useId, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { LoaderCircle, UploadCloud, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { adminFetch } from '@/lib/api/admin-fetch'

interface ImageUploadFieldProps {
  label: string
  hint?: string
  value: string
  onChange: (url: string) => void
}

/**
 * Campo genérico de imagem no admin (logo, banner…): upload via
 * `POST /api/admin/upload` ou URL manual. Mesmo fluxo do campo de produto.
 */
export function ImageUploadField({ label, hint, value, onChange }: ImageUploadFieldProps) {
  const tp = useTranslations('admin.products')
  const id = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)

  async function handleFile(file: File) {
    setUploadError(null)
    setUploading(true)
    try {
      const body = new FormData()
      body.append('file', file)
      const res = await adminFetch('/api/admin/upload', { method: 'POST', body })
      const data = await res.json()
      if (!res.ok) {
        setUploadError(data.error ?? 'Falha no upload da imagem.')
        return
      }
      onChange(data.url)
    } catch {
      setUploadError('Erro de conexão ao enviar a imagem.')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {hint && <p className="text-xs text-texto-suave">{hint}</p>}

      {value && (
        <div className="flex items-start gap-2">
          {/* Preview: <img> simples — a URL pode ser de qualquer origem. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={value}
            alt={`Pré-visualização: ${label}`}
            className="max-h-32 rounded-md border border-border object-contain"
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => onChange('')}
            aria-label={`Remover ${label}`}
          >
            <X className="size-4" />
          </Button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) void handleFile(file)
            e.target.value = ''
          }}
        />
        <Button
          type="button"
          variant="outline"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
        >
          {uploading ? (
            <LoaderCircle className="size-4 animate-spin" />
          ) : (
            <UploadCloud className="size-4" />
          )}
          {value ? 'Trocar imagem' : 'Enviar imagem'}
        </Button>
        <span className="text-xs text-muted-foreground">
          {tp('images.formatsSingle')}
        </span>
      </div>

      <div className="pt-1">
        <Input
          id={id}
          placeholder={tp('images.urlHint')}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>

      {uploadError && (
        <p role="alert" className="text-sm text-destructive">
          {uploadError}
        </p>
      )}
    </div>
  )
}
