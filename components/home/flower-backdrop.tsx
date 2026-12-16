import type { CSSProperties } from 'react'
import { PetalField } from '@/components/ui/petal-field'
import type { FlowerTheme } from '@/lib/flower-theme'

/** Gradiente de três tons com a luz atrás do buquê. Só CSS: entra junto com o HTML. */
export function flowerGradient(theme: FlowerTheme): string {
  return `
    radial-gradient(ellipse 60% 70% at 74% 46%, ${theme.glow}55, transparent 72%),
    radial-gradient(ellipse 70% 60% at 8% 0%, ${theme.bg2}, transparent 70%),
    linear-gradient(155deg, ${theme.bg2} 0%, ${theme.bg} 42%, ${theme.bg3} 100%)`
}

/** Variáveis de cor que o texto do hero herda (ver `.flower-copy` em globals.css). */
export function flowerInkVars(theme: FlowerTheme): CSSProperties {
  return { '--flower-ink': theme.ink, '--flower-bg': theme.bg2 } as CSSProperties
}

/**
 * As camadas de atmosfera: raios de luz girando devagar, vinheta, grão de filme
 * e (opcional) pétalas caindo. Tudo decorativo, por isso `aria-hidden`.
 * O gradiente em si vai no `style` da seção, para poder ser trocado por slide.
 */
export function FlowerAtmosphere({
  theme,
  petals = true,
  glowSide = 'right',
}: {
  theme: FlowerTheme
  petals?: boolean
  /** De que lado fica a luz (onde está o buquê). */
  glowSide?: 'right' | 'center'
}) {
  const center = glowSide === 'center'
  return (
    <>
      {/* Os raios passam da borda de propósito; esta camada corta o excesso, senão a
          página ganha rolagem lateral (a seção pode não ter overflow próprio). */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-clip">
        <div
          className={
            center
              ? 'flower-rays absolute left-1/2 top-1/2 size-[150vmin] -translate-x-1/2 -translate-y-1/2'
              : 'flower-rays absolute -right-[10%] top-1/2 size-[130vmin] -translate-y-1/2'
          }
          style={{
            background: `repeating-conic-gradient(from 0deg, ${theme.glow}57 0deg 5deg, transparent 5deg 22deg)`,
          }}
        />
      </div>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background: `radial-gradient(ellipse 85% 85% at ${center ? '50%' : '62%'} 46%, transparent 50%, ${theme.shade} 100%)`,
        }}
      />
      <div aria-hidden className="flower-grain pointer-events-none absolute inset-0 -z-10" />
      {petals && (
        <PetalField
          palette={theme.petals}
          className="pointer-events-none absolute inset-0 -z-[5] size-full"
        />
      )}
    </>
  )
}
