'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Play } from 'lucide-react'
import { SmartImage } from '@/components/ui/smart-image'
import { cn } from '@/lib/utils'
import type { ProductVideo } from '@/types/product'

interface GalleryLabels {
  /** "Ver vídeo {number} de <produto>" — traduzido no servidor; `{number}` é trocado aqui (função não passa de servidor a cliente). */
  viewVideo: string
  videoAlt: string
}

const DEFAULT_LABELS: GalleryLabels = {
  viewVideo: 'Ver vídeo {number}',
  videoAlt: 'Vídeo do produto',
}

type MediaItem =
  | { kind: 'photo'; url: string }
  | { kind: 'video'; video: ProductVideo }

/**
 * Galeria da página de produto: mídia grande + miniaturas. As fotos vêm
 * primeiro, depois os vídeos. A área principal tem sempre a MESMA proporção,
 * então trocar foto/vídeo não faz o layout pular. Com uma única mídia,
 * renderiza só a principal (sem miniaturas).
 */
export function ProductGallery({
  images,
  videos = [],
  name,
  soldOut,
  labels = DEFAULT_LABELS,
}: {
  images: string[]
  videos?: ProductVideo[]
  name: string
  soldOut: boolean
  labels?: GalleryLabels
}) {
  const photos = images.length > 0 ? images : ['/placeholder.svg']
  const items: MediaItem[] = [
    ...photos.map((url) => ({ kind: 'photo', url }) as const),
    ...videos.map((video) => ({ kind: 'video', video }) as const),
  ]
  const [active, setActive] = useState(0)
  const current = items[Math.min(active, items.length - 1)]
  const swipeStart = useRef<number | null>(null)

  // Deslizar na foto troca de mídia (celular). Vídeo fica de fora: os controles
  // dele usam o gesto horizontal.
  const onSwipeEnd = (x: number) => {
    const start = swipeStart.current
    swipeStart.current = null
    if (start === null || items.length < 2) return
    const delta = x - start
    if (Math.abs(delta) < 48) return
    setActive((i) => Math.min(items.length - 1, Math.max(0, i + (delta < 0 ? 1 : -1))))
  }

  return (
    <div className="flex flex-col gap-3">
      <div
        className={cn(
          'relative aspect-square overflow-hidden',
          current.kind === 'video' ? 'bg-tinta' : 'bg-muted',
        )}
        style={{ touchAction: 'pan-y' }}
        onTouchStart={(e) => {
          swipeStart.current =
            current.kind === 'photo' ? e.touches[0].clientX : null
        }}
        onTouchEnd={(e) => onSwipeEnd(e.changedTouches[0].clientX)}
      >
        {current.kind === 'photo' ? (
          <SmartImage
            src={current.url}
            alt={name}
            fill
            priority
            sizes="(max-width: 768px) 100vw, 50vw"
            className="object-cover"
          />
        ) : (
          <GalleryVideo
            // Trocar de vídeo remonta o elemento: nada do anterior continua tocando.
            key={current.video.url}
            video={current.video}
            label={labels.videoAlt}
          />
        )}
        {soldOut && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/60">
            <span className="rounded-full bg-foreground px-5 py-2 text-sm font-medium text-background">
              Esgotado
            </span>
          </div>
        )}
      </div>

      {items.length > 1 && (
        <ul className="flex gap-2 overflow-x-auto pb-1">
          {items.map((item, index) => (
            <li key={`${item.kind === 'photo' ? item.url : item.video.url}-${index}`}>
              <button
                type="button"
                onClick={() => setActive(index)}
                aria-label={
                  item.kind === 'photo'
                    ? `Ver foto ${index + 1} de ${name}`
                    : labels.viewVideo.replace('{number}', String(index - photos.length + 1))
                }
                aria-current={index === active}
                className={cn(
                  'relative block size-16 shrink-0 overflow-hidden border-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                  index === active
                    ? 'border-vinho'
                    : 'border-transparent hover:border-border',
                )}
              >
                <SmartImage
                  src={item.kind === 'photo' ? item.url : item.video.posterUrl}
                  alt=""
                  fill
                  sizes="64px"
                  className="object-cover"
                />
                {item.kind === 'video' && (
                  <span className="absolute inset-0 flex items-center justify-center bg-tinta/30">
                    <Play className="size-4 fill-creme text-creme" aria-hidden />
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia('(prefers-reduced-motion: reduce)')
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

/** No servidor assume "reduzir": o vídeo nunca começa sozinho antes de o cliente confirmar. */
function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    () => true,
  )
}

/**
 * Vídeo sem som e em laço, que NÃO baixa nada até aparecer: `preload="none"` +
 * pôster, e o play só roda enquanto o vídeo está visível. Quem pediu menos
 * movimento recebe os controles e aperta o play se quiser.
 */
function GalleryVideo({ video, label }: { video: ProductVideo; label: string }) {
  const ref = useRef<HTMLVideoElement>(null)
  const reduceMotion = usePrefersReducedMotion()

  useEffect(() => {
    const element = ref.current
    if (!element || reduceMotion || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) void element.play().catch(() => {})
        else element.pause()
      },
      { threshold: 0.5 },
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [reduceMotion])

  return (
    <video
      ref={ref}
      src={video.url}
      poster={video.posterUrl}
      muted
      loop
      playsInline
      preload="none"
      controls={reduceMotion}
      aria-label={label}
      className="size-full object-contain"
    />
  )
}
