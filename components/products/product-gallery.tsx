'use client'

import { useState } from 'react'
import { SmartImage } from '@/components/ui/smart-image'
import { cn } from '@/lib/utils'

/**
 * Galeria da página de produto: foto grande + miniaturas. Com uma única foto,
 * renderiza só a imagem principal (sem miniaturas).
 */
export function ProductGallery({
  images,
  name,
  soldOut,
}: {
  images: string[]
  name: string
  soldOut: boolean
}) {
  const photos = images.length > 0 ? images : ['/placeholder.svg']
  const [active, setActive] = useState(0)
  const current = photos[Math.min(active, photos.length - 1)]

  return (
    <div className="flex flex-col gap-3">
      <div className="relative aspect-square overflow-hidden rounded-2xl bg-muted">
        <SmartImage
          src={current}
          alt={name}
          fill
          priority
          sizes="(max-width: 768px) 100vw, 50vw"
          className="object-cover"
        />
        {soldOut && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/60">
            <span className="rounded-full bg-foreground px-5 py-2 text-sm font-medium text-background">
              Esgotado
            </span>
          </div>
        )}
      </div>

      {photos.length > 1 && (
        <ul className="flex flex-wrap gap-2">
          {photos.map((url, index) => (
            <li key={`${url}-${index}`}>
              <button
                type="button"
                onClick={() => setActive(index)}
                aria-label={`Ver foto ${index + 1} de ${name}`}
                aria-current={index === active}
                className={cn(
                  'relative size-16 overflow-hidden rounded-lg border-2 transition-colors',
                  index === active
                    ? 'border-vinho'
                    : 'border-transparent hover:border-border',
                )}
              >
                <SmartImage
                  src={url}
                  alt=""
                  fill
                  sizes="64px"
                  className="object-cover"
                />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
