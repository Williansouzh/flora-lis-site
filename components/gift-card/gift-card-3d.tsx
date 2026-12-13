'use client'

import { useEffect, useRef, useState, useSyncExternalStore, type PointerEvent } from 'react'
import { PenLine } from 'lucide-react'
import { cn } from '@/lib/utils'
import { FlowerAtmosphere, flowerGradient } from '@/components/home/flower-backdrop'
import { deriveFlowerTheme } from '@/lib/flower-theme'
import { giftCardBackImage, type GiftCardTemplateSnapshot } from '@/types/gift-card'
import { caveat } from './fonts'
import { GiftCardMessage, type GiftCardLineLabels } from './gift-card-message'
import styles from './gift-card.module.css'

export type GiftCardFace = 'front' | 'back'

export interface GiftCard3DLabels extends GiftCardLineLabels {
  front: string
  back: string
  replay: string
  dragHint: string
  /** Legenda quando a loja imprime a mensagem. */
  printed: string
  /** Legenda quando a florista escreve à mão. */
  handwritten: string
}

interface Props {
  template: GiftCardTemplateSnapshot
  to: string
  message: string
  from: string
  /** Face pedida pelo formulário (o campo de mensagem focado vira o cartão). */
  face: GiftCardFace
  onFaceChange: (face: GiftCardFace) => void
  labels: GiftCard3DLabels
  /** Largura máxima do cartão, em px. */
  maxWidth?: number
  /** Cor da loja: com ela o cartão ganha um palco com luz e pétalas. */
  stageAccent?: string
}

const REDUCED_QUERY = '(prefers-reduced-motion: reduce)'
const FLIP_MS = 950

function subscribeReduced(onChange: () => void) {
  const query = window.matchMedia(REDUCED_QUERY)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReduced,
    () => window.matchMedia(REDUCED_QUERY).matches,
    () => false,
  )
}

const faceAt = (rot: number): GiftCardFace =>
  ((Math.round(rot / 180) % 2) + 2) % 2 === 1 ? 'back' : 'front'

interface View {
  rot: number
  face: GiftCardFace
  flipping: boolean
  flipCount: number
}

/**
 * O cartão do pedido em 3D: a foto real da frente, o verso com a mensagem
 * sendo escrita. Gira pelos botões, arrastando (dedo ou mouse) e sozinho
 * quando o cliente começa a digitar. Inclina de leve sob o mouse.
 *
 * Nada se mexe ao abrir: o primeiro movimento é sempre resposta a um gesto.
 * Com "reduzir movimento" ligado no aparelho, a troca de face é um esmaecimento.
 */
export function GiftCard3D({
  template,
  to,
  message,
  from,
  face,
  onFaceChange,
  labels,
  maxWidth = 300,
  stageAccent,
}: Props) {
  const stage = stageAccent ? deriveFlowerTheme(stageAccent) : null
  const reduced = useReducedMotion()
  const [view, setView] = useState<View>(() => ({
    rot: face === 'back' ? 180 : 0,
    face,
    flipping: false,
    flipCount: 0,
  }))
  // O formulário pediu a outra face: gira PARA A FRENTE (+180°), nunca volta.
  if (view.face !== face) {
    setView({ rot: view.rot + 180, face, flipping: true, flipCount: view.flipCount + 1 })
  }

  const [tilt, setTilt] = useState({ x: 0, y: 0 })
  const [dragRot, setDragRot] = useState<number | null>(null)
  const drag = useRef<{ x: number; rot: number; moved: boolean } | null>(null)
  const [replay, setReplay] = useState({ token: 0, delayMs: 0 })

  useEffect(() => {
    if (!view.flipping) return
    const timer = setTimeout(() => setView((current) => ({ ...current, flipping: false })), FLIP_MS)
    return () => clearTimeout(timer)
  }, [view.flipping, view.flipCount])

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (reduced || (event.pointerType === 'mouse' && event.button !== 0)) return
    drag.current = { x: event.clientX, rot: view.rot, moved: false }
    event.currentTarget.setPointerCapture(event.pointerId)
    setTilt({ x: 0, y: 0 })
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current
    if (current) {
      const dx = event.clientX - current.x
      if (!current.moved && Math.abs(dx) < 4) return
      current.moved = true
      setDragRot(current.rot + dx * 0.6)
      return
    }
    if (reduced || event.pointerType !== 'mouse') return
    const box = event.currentTarget.getBoundingClientRect()
    setTilt({
      x: ((event.clientX - box.left) / box.width - 0.5) * 16,
      y: -((event.clientY - box.top) / box.height - 0.5) * 12,
    })
  }

  function endDrag() {
    const current = drag.current
    drag.current = null
    if (!current?.moved || dragRot === null) {
      setDragRot(null)
      return
    }
    const snapped = Math.round(dragRot / 180) * 180
    const snappedFace = faceAt(snapped)
    setDragRot(null)
    setView({ rot: snapped, face: snappedFace, flipping: true, flipCount: view.flipCount + 1 })
    if (snappedFace !== face) onFaceChange(snappedFace)
  }

  function rewrite() {
    const flips = face !== 'back'
    if (flips) onFaceChange('back')
    setReplay((current) => ({
      token: current.token + 1,
      delayMs: flips && !reduced ? 520 : 60,
    }))
  }

  const rot = dragRot ?? view.rot
  const transform = reduced
    ? 'none'
    : `rotateX(${tilt.y.toFixed(2)}deg) rotateY(${(rot + tilt.x).toFixed(2)}deg)`
  const transition =
    dragRot !== null
      ? 'none'
      : view.flipping
        ? 'transform 0.9s cubic-bezier(0.3, 1.22, 0.45, 1)'
        : 'transform 0.3s ease-out'
  const glossPosition = `${(50 - tilt.x * 3).toFixed(1)}% 50%`
  const shadowClass =
    view.flipCount === 0 ? undefined : view.flipCount % 2 ? styles.squashA : styles.squashB
  const showingBack = faceAt(rot) === 'back'

  const segment = (active: boolean) =>
    cn(
      'min-h-10 rounded-full px-4 text-sm font-medium transition-colors active:scale-[0.96]',
      active ? 'bg-vinho text-primary-foreground' : 'text-vinho hover:bg-vinho/5',
    )

  return (
    <div className={cn('flex flex-col items-center gap-4', caveat.variable)}>
      {/* Visual: o texto real está nos campos do formulário, então a prévia
          fica fora da árvore de acessibilidade para não ser lida duas vezes. */}
      <div
        aria-hidden="true"
        className={cn(
          styles.stage,
          reduced && styles.crossfade,
          'w-full',
          stage && 'isolate overflow-hidden rounded-2xl !pb-10 !pt-6',
        )}
        style={stage ? { background: flowerGradient(stage) } : undefined}
        data-dragging={dragRot !== null}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onPointerLeave={() => !drag.current && setTilt({ x: 0, y: 0 })}
      >
        {stage && <FlowerAtmosphere theme={stage} glowSide="center" />}
        <div className={cn(styles.shadow, shadowClass)} />
        <div
          className={styles.card}
          style={{
            width: `min(${maxWidth}px, 72vw)`,
            aspectRatio: `${template.widthMm} / ${template.heightMm}`,
            transform,
            transition,
          }}
        >
          <div className={cn(styles.edge, styles.edgeLeft)} />
          <div className={cn(styles.edge, styles.edgeRight)} />
          <div className={cn(styles.face, styles.front)} style={reduced ? { opacity: face === 'front' ? 1 : 0 } : undefined}>
            {/* eslint-disable-next-line @next/next/no-img-element -- foto enviada pela loja, de qualquer origem */}
            <img src={template.frontImage} alt="" className={styles.image} draggable={false} decoding="async" />
            <div className={styles.gloss} style={{ backgroundPosition: glossPosition }} />
          </div>
          <div
            className={cn(styles.face, styles.back)}
            style={{
              backgroundImage: `url("${giftCardBackImage(template)}")`,
              ...(reduced ? { opacity: face === 'back' ? 1 : 0 } : {}),
            }}
          >
            <div className={styles.backContent}>
              <GiftCardMessage
                template={template}
                to={to}
                message={message}
                from={from}
                labels={labels}
                replayToken={replay.token}
                replayDelayMs={replay.delayMs}
              />
            </div>
            <div className={styles.gloss} style={{ backgroundPosition: glossPosition }} />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2.5">
        <div className="flex gap-1 rounded-full border border-border bg-background p-1">
          <button type="button" aria-pressed={!showingBack} onClick={() => onFaceChange('front')} className={segment(!showingBack)}>
            {labels.front}
          </button>
          <button type="button" aria-pressed={showingBack} onClick={() => onFaceChange('back')} className={segment(showingBack)}>
            {labels.back}
          </button>
        </div>
        <button
          type="button"
          onClick={rewrite}
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-vinho px-4 text-sm font-medium text-vinho transition-colors hover:bg-vinho/5 active:scale-[0.96]"
        >
          <PenLine className="size-4" aria-hidden />
          {labels.replay}
        </button>
      </div>
      <p className="max-w-xs text-center text-xs leading-relaxed text-muted-foreground text-pretty">
        {template.finish === 'printed' ? labels.printed : labels.handwritten}{' '}
        {reduced ? '' : labels.dragHint}
      </p>
    </div>
  )
}
