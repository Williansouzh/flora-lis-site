/* eslint-disable @next/next/no-img-element -- SVG (placeholders de template)
   é servido como <img> same-origin; usa-se next/image para o resto. */
import Image from 'next/image'
import { cn } from '@/lib/utils'

/**
 * Imagem padronizada do projeto (encapsula `next/image`).
 *
 * - `alt` é OBRIGATÓRIO (acessibilidade garantida em tempo de compilação).
 * - Aplica `placeholder="blur"` com um blur rosa-claro padrão, a menos que um
 *   `blurDataURL` específico seja passado (ou `blur={false}` para desativar).
 * - Aceita `fill` (container com aspect-ratio) ou `width`/`height` explícitos.
 *
 * Uso típico:
 *   <SmartImage src={url} alt="Buquê" fill sizes="(max-width:768px) 50vw, 25vw" />
 */

/** Blur genérico padrão: 1x1 PNG rosa-claro (#F7E6EC) em base64. */
export const DEFAULT_BLUR_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4/uwNAAWhAsqYlfvrAAAAAElFTkSuQmCC'

type CommonProps = {
  src: string
  /** Texto alternativo — obrigatório por acessibilidade. */
  alt: string
  className?: string
  sizes?: string
  priority?: boolean
  quality?: number
  /** Blur específico; se omitido usa o padrão. `false` desativa o blur. */
  blurDataURL?: string | false
  /** Falha ao carregar (ex.: objeto ausente no CDN) — quem usa decide o fallback. */
  onError?: () => void
}

type FillProps = CommonProps & {
  fill: true
  width?: never
  height?: never
}

type FixedProps = CommonProps & {
  fill?: false
  width: number
  height: number
}

export type SmartImageProps = FillProps | FixedProps

export function SmartImage({
  src,
  alt,
  className,
  sizes,
  priority,
  quality,
  blurDataURL,
  onError,
  ...rest
}: SmartImageProps) {
  // Renderiza como <img> same-origin (fora do otimizador do next/image):
  //  - SVG: placeholders de template (uploads de usuário são sempre WebP, então
  //    nenhum SVG de terceiros chega aqui);
  //  - /uploads/*: a rota faz redirect 302 para o CDN/S3, e o otimizador do
  //    Next NÃO segue redirect (retorna 400). O <img> deixa o navegador seguir
  //    o redirect até o objeto público no S3. `fill` vira posição absoluta.
  if (src.endsWith('.svg') || src.startsWith('/uploads/')) {
    const fill = 'fill' in rest && rest.fill
    return (
      <img
        src={src}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        onError={onError}
        className={cn(fill && 'absolute inset-0 h-full w-full', className)}
        {...(fill ? {} : { width: rest.width, height: rest.height })}
      />
    )
  }

  const blurProps =
    blurDataURL === false
      ? {}
      : ({
          placeholder: 'blur' as const,
          blurDataURL: blurDataURL ?? DEFAULT_BLUR_DATA_URL,
        })

  return (
    <Image
      src={src}
      alt={alt}
      sizes={sizes}
      priority={priority}
      quality={quality}
      onError={onError}
      className={cn(className)}
      {...blurProps}
      {...rest}
    />
  )
}
