'use client'

import { useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { LoaderCircle, UploadCloud } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { FieldError } from '@/components/ui/field-error'
import { adminFetch } from '@/lib/api/admin-fetch'

interface ProductImageFieldProps {
  value?: string
  onChange: (url: string) => void
  error?: string
}

/**
 * Campo de imagem do produto no admin. Faz **upload do arquivo** para a própria
 * aplicação (`POST /api/admin/upload`), que grava a imagem e devolve a URL
 * (`/uploads/<tenant>/<arquivo>`) — armazenada em `images`. Também aceita uma URL manual
 * como alternativa (ex.: imagens locais já existentes em `/images/...`).
 */
export function ProductImageField({ value, onChange, error }: ProductImageFieldProps) {
  const tx = useTranslations('admin.products')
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
      <Label>{tx('images.single')}</Label>

      {value && (
        // Preview no admin: <img> simples porque a URL pode ser de qualquer
        // origem (paths locais ou /uploads), fora do escopo do next/image aqui.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={value}
          alt="Pré-visualização da imagem do produto"
          className="size-32 rounded-md border border-border object-cover"
        />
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
            e.target.value = '' // permite reenviar o mesmo arquivo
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
        <span className="text-xs text-muted-foreground">{tx('images.formatsSingle')}</span>
      </div>

      <div className="pt-1">
        <Label htmlFor="image-url" className="text-xs text-muted-foreground">
          ou informe uma URL
        </Label>
        <Input
          id="image-url"
          placeholder={tx('images.placeholder')}
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>

      {uploadError && (
        <p role="alert" className="text-sm text-destructive">
          {uploadError}
        </p>
      )}
      <FieldError message={error} />
    </div>
  )
}
