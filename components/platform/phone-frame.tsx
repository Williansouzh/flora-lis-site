import { SmartImage } from '@/components/ui/smart-image'

/**
 * Celular desenhado em CSS sobre o print do desktop: moldura escura, cantos
 * arredondados e a "ilha" no topo. Tudo em proporção da largura, para o
 * aparelho escalar junto com o card. Sai pela base do card, como nas
 * vitrines de referência.
 */
export function PhoneFrame({ src, alt }: { src: string; alt: string }) {
  return (
    <div className="absolute right-[5%] top-[16%] w-[31%] rounded-[13%/6%] bg-neutral-900 p-[1.5%] shadow-[0_24px_48px_-12px_rgb(0_0_0/0.45)]">
      <div className="relative aspect-[390/844] overflow-hidden rounded-[11.5%/5.3%] bg-background">
        <SmartImage
          src={src}
          alt={alt}
          fill
          sizes="(max-width: 768px) 26vw, 19vw"
          className="object-cover object-top"
        />
        <span
          aria-hidden
          className="absolute left-1/2 top-[1.6%] h-[2.6%] w-[28%] -translate-x-1/2 rounded-full bg-neutral-900"
        />
      </div>
    </div>
  )
}
