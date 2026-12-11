'use client'

import { useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { ArrowLeft, ArrowRight, LoaderCircle, Play, UploadCloud, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { FieldError } from '@/components/ui/field-error'
import { adminFetch } from '@/lib/api/admin-fetch'
import { captureVideo, VideoCaptureError } from '@/lib/video/capture-poster'
import {
  MAX_VIDEO_BYTES,
  MAX_VIDEO_DURATION_SEC,
  MAX_VIDEOS_PER_PRODUCT,
} from '@/lib/upload-config'
import type { ProductVideo } from '@/types/product'

interface ProductVideosFieldProps {
  value: ProductVideo[]
  onChange: (videos: ProductVideo[]) => void
  error?: string
}

/**
 * Vídeos curtos do produto: envio, ordem e remoção. O navegador lê a duração e
 * tira a capa; o servidor confere tipo, duração e tamanho de novo.
 */
export function ProductVideosField({ value, onChange, error }: ProductVideosFieldProps) {
  const t = useTranslations('admin.products.videos')
  const inputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const isFull = value.length >= MAX_VIDEOS_PER_PRODUCT

  async function handleFile(file: File) {
    setUploadError(null)
    if (file.size > MAX_VIDEO_BYTES) {
      setUploadError(t('errors.tooBig', { mb: MAX_VIDEO_BYTES / 1024 / 1024 }))
      return
    }
    setUploading(true)
    try {
      const captured = await captureVideo(file)
      if (captured.durationSec > MAX_VIDEO_DURATION_SEC) {
        setUploadError(
          t('errors.tooLong', {
            seconds: Math.ceil(captured.durationSec),
            max: MAX_VIDEO_DURATION_SEC,
          }),
        )
        return
      }
      const body = new FormData()
      body.append('file', file)
      body.append('poster', captured.poster, 'capa.jpg')
      const res = await adminFetch('/api/admin/upload/video', { method: 'POST', body })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setUploadError(data.error ?? t('errors.failed'))
        return
      }
      onChange([
        ...value,
        { url: data.url, posterUrl: data.posterUrl, durationSec: data.durationSec },
      ])
    } catch (caught) {
      setUploadError(caught instanceof VideoCaptureError ? caught.message : t('errors.connection'))
    } finally {
      setUploading(false)
    }
  }

  function move(index: number, delta: -1 | 1) {
    const target = index + delta
    if (target < 0 || target >= value.length) return
    const next = [...value]
    ;[next[index], next[target]] = [next[target], next[index]]
    onChange(next)
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <Label>{t('title')}</Label>
        <span className="text-xs text-muted-foreground">
          {t('count', { count: value.length, max: MAX_VIDEOS_PER_PRODUCT })}
        </span>
      </div>
      <p className="text-xs text-muted-foreground">
        {t('hint', { seconds: MAX_VIDEO_DURATION_SEC, mb: MAX_VIDEO_BYTES / 1024 / 1024 })}
      </p>

      {value.length > 0 && (
        <ul className="flex flex-wrap gap-3">
          {value.map((video, index) => (
            <li key={`${video.url}-${index}`} className="relative">
              {/* Capa: <img> simples, a URL é same-origin (/uploads). */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={video.posterUrl}
                alt={t('posterAlt', { number: index + 1 })}
                className="h-40 w-24 rounded-md border border-border object-cover"
              />
              <span className="absolute left-1 top-1 flex items-center gap-1 rounded-full bg-vinho px-2 py-0.5 text-[0.65rem] font-medium text-primary-foreground">
                <Play className="size-2.5" aria-hidden />
                {Math.round(video.durationSec)}s
              </span>
              <div className="mt-1 flex items-center justify-center gap-0.5">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => move(index, -1)}
                  disabled={index === 0}
                  aria-label={t('moveLeft', { number: index + 1 })}
                >
                  <ArrowLeft className="size-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => move(index, 1)}
                  disabled={index === value.length - 1}
                  aria-label={t('moveRight', { number: index + 1 })}
                >
                  <ArrowRight className="size-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => onChange(value.filter((_, i) => i !== index))}
                  aria-label={t('remove', { number: index + 1 })}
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
          accept="video/mp4,video/webm"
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
          disabled={uploading || isFull}
          onClick={() => inputRef.current?.click()}
        >
          {uploading ? (
            <LoaderCircle className="size-4 animate-spin" />
          ) : (
            <UploadCloud className="size-4" />
          )}
          {uploading ? t('uploading') : value.length === 0 ? t('send') : t('add')}
        </Button>
      </div>

      {isFull && <p className="text-xs text-texto-suave">{t('full', { max: MAX_VIDEOS_PER_PRODUCT })}</p>}
      {uploadError && (
        <p role="alert" className="text-sm text-destructive">
          {uploadError}
        </p>
      )}
      <FieldError message={error} />
    </div>
  )
}
