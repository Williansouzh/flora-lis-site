'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { caveat } from '@/components/gift-card/fonts'
import {
  FlowerAtmosphere,
  flowerGradient,
} from '@/components/home/flower-backdrop'
import type { FlowerTheme } from '@/lib/flower-theme'
import {
  createBouquetScene,
  renderFlowerThumbs,
  type BouquetFlower,
  type BouquetScene,
  type BouquetState,
} from './scene'

export interface BouquetPreviewLabels {
  label: string
  hint: string
  unavailable: string
}

const REDUCED_QUERY = '(prefers-reduced-motion: reduce)'
const subscribeNever = () => () => {}

let webglCache: boolean | undefined
/** Testa uma vez se o navegador abre um contexto WebGL. */
function hasWebGL() {
  if (webglCache === undefined) {
    try {
      const gl = document.createElement('canvas').getContext('webgl2')
      webglCache = !!gl
      gl?.getExtension('WEBGL_lose_context')?.loseContext()
    } catch {
      webglCache = false
    }
  }
  return webglCache
}
function subscribeReduced(onChange: () => void) {
  const query = window.matchMedia(REDUCED_QUERY)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

/**
 * Prévia 3D da cesta. Só é carregada pelo `bouquet-preview-lazy`, que a tira
 * do first load da vitrine (three.js é maior que o resto da página junto).
 */
export function BouquetPreview({
  state,
  labels,
  onThumbs,
  theme,
  className = '',
}: {
  state: BouquetState
  labels: BouquetPreviewLabels
  /** Veste o palco com a cor da paleta escolhida (gradiente, luz, pétalas). */
  theme?: FlowerTheme
  className?: string
  onThumbs?: (thumbs: Partial<Record<BouquetFlower, string>>) => void
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const sceneRef = useRef<BouquetScene | null>(null)
  const appliedRef = useRef('')
  const stateRef = useRef(state)
  const thumbsRef = useRef(onThumbs)
  const webgl = useSyncExternalStore(subscribeNever, hasWebGL, () => true)
  const reducedMotion = useSyncExternalStore(
    subscribeReduced,
    () => window.matchMedia(REDUCED_QUERY).matches,
    () => false,
  )
  const stateKey = JSON.stringify(state)
  // A camada anterior fica por baixo enquanto a nova aparece: troca de cor em
  // fusão, sem o clarão de um gradiente trocado de uma vez.
  const [layers, setLayers] = useState<{ prev?: FlowerTheme; cur?: FlowerTheme }>(
    { cur: theme },
  )
  if (layers.cur?.bg !== theme?.bg) {
    // Ajuste de estado durante a renderização (padrão do React): sem efeito extra.
    setLayers({ prev: layers.cur, cur: theme })
  }

  useEffect(() => {
    stateRef.current = state
    thumbsRef.current = onThumbs
  })

  // Uma cena por montagem; as escolhas chegam por update().
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !webgl) return
    let scene: BouquetScene
    try {
      scene = createBouquetScene(canvas, {
        cardFont: `${caveat.style.fontFamily}, cursive`,
        reducedMotion,
      })
    } catch {
      return
    }
    sceneRef.current = scene
    // Primeiro desenho sem animação: nada se mexe ao abrir a página.
    scene.update(stateRef.current, { animate: false })
    appliedRef.current = JSON.stringify(stateRef.current)
    const idle = window.setTimeout(() => {
      const thumbs = renderFlowerThumbs()
      if (Object.keys(thumbs).length) thumbsRef.current?.(thumbs)
    }, 300)
    return () => {
      window.clearTimeout(idle)
      sceneRef.current = null
      appliedRef.current = ''
      scene.dispose()
    }
  }, [reducedMotion, webgl])

  useEffect(() => {
    if (!sceneRef.current || appliedRef.current === stateKey) return
    appliedRef.current = stateKey
    sceneRef.current.update(JSON.parse(stateKey) as BouquetState)
  }, [stateKey])

  if (!webgl) {
    return (
      <div className="flex aspect-[13/14] w-full items-center justify-center rounded-3xl bg-[#f0e7d9] p-8 text-center text-sm text-texto-suave">
        {labels.unavailable}
      </div>
    )
  }

  return (
    <div
      className={`relative isolate aspect-[13/14] w-full overflow-hidden rounded-3xl ${caveat.variable} ${className}`}
      style={
        layers.cur
          ? { background: flowerGradient(layers.cur) }
          : {
              background:
                'radial-gradient(120% 90% at 50% 28%, #fbf7f0 0%, #f0e7d9 62%, #e4d6c1 100%)',
            }
      }
    >
      {layers.cur && (
        <>
          {layers.prev && (
            <div
              aria-hidden
              className="absolute inset-0 -z-10"
              style={{ background: flowerGradient(layers.prev) }}
            />
          )}
          <div
            key={layers.cur.bg}
            aria-hidden
            className="stage-fade absolute inset-0 -z-10"
            style={{ background: flowerGradient(layers.cur) }}
          />
          <FlowerAtmosphere theme={layers.cur} glowSide="center" />
        </>
      )}
      <canvas
        ref={canvasRef}
        role="img"
        tabIndex={0}
        aria-label={labels.label}
        className="absolute inset-0 block size-full cursor-grab touch-pan-y rounded-3xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vinho active:cursor-grabbing"
      />
      <p
        className="pointer-events-none absolute inset-x-0 bottom-3.5 m-0 text-center text-[13px] max-lg:hidden text-texto-suave"
        style={layers.cur ? { color: layers.cur.ink, opacity: 0.85 } : undefined}
      >
        {labels.hint}
      </p>
    </div>
  )
}
