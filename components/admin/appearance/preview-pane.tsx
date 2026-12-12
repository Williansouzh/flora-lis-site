'use client'

import { useEffect, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Monitor, RefreshCw, Smartphone } from 'lucide-react'
import { cn } from '@/lib/utils'
import { PREVIEW_MESSAGE, PREVIEW_READY, type PreviewDraft } from './preview-canvas'

/**
 * Painel de prévia: um <iframe> com a home real da loja, alimentado pelo
 * rascunho ainda não salvo.
 *
 * A vitrine é SSR e cacheada, então abrir a loja num iframe mostraria o estado
 * SALVO — inútil enquanto se ajusta uma cor. Aqui o iframe aponta para
 * `/admin/aparencia/preview`, que renderiza os componentes reais no cliente e
 * recebe o tema por postMessage.
 */

/** Larguras de simulação. O iframe renderiza nelas e é reduzido por escala. */
const WIDTHS = { desktop: 1280, mobile: 390 } as const
type DeviceKey = keyof typeof WIDTHS

/**
 * Espera antes de enviar o rascunho. Digitar um título dispara um render por
 * tecla; sem isto a prévia refaria o layout a cada letra.
 */
const DEBOUNCE_MS = 300

export function PreviewPane({ draft }: { draft: PreviewDraft }) {
  const ta = useTranslations('admin.appearance')
  const frameRef = useRef<HTMLIFrameElement>(null)
  const shellRef = useRef<HTMLDivElement>(null)
  const [device, setDevice] = useState<DeviceKey>('desktop')
  const [scale, setScale] = useState(1)

  useEffect(() => {
    if (!window.matchMedia('(max-width: 767px)').matches) return
    const frame = window.requestAnimationFrame(() => setDevice('mobile'))
    return () => window.cancelAnimationFrame(frame)
  }, [])
  /*
   * Quantas vezes o iframe se anunciou pronto. É contador e não booleano de
   * propósito: recarregar o iframe (botão "atualizar") emite READY de novo, e
   * o efeito de envio precisa disparar outra vez para repovoar a prévia.
   */
  const [readyTick, setReadyTick] = useState(0)

  // O rascunho vira string uma vez só: é a dependência do efeito de envio e
  // comparar objeto por identidade reenviaria a cada render do painel.
  const payload = JSON.stringify(draft)

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return
      if ((event.data as { type?: string })?.type !== PREVIEW_READY) return
      setReadyTick((n) => n + 1)
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])

  useEffect(() => {
    if (readyTick === 0) return
    const id = setTimeout(() => {
      frameRef.current?.contentWindow?.postMessage(
        { type: PREVIEW_MESSAGE, draft: JSON.parse(payload) as PreviewDraft },
        window.location.origin,
      )
    }, DEBOUNCE_MS)
    return () => clearTimeout(id)
  }, [payload, readyTick])

  // A prévia renderiza em 1280 (ou 390) e é reduzida para caber na coluna —
  // sem isso, uma grade de 4 colunas nunca apareceria como 4 colunas.
  useEffect(() => {
    const shell = shellRef.current
    if (!shell) return
    const observer = new ResizeObserver(([entry]) => {
      setScale(Math.min(1, entry.contentRect.width / WIDTHS[device]))
    })
    observer.observe(shell)
    return () => observer.disconnect()
  }, [device])

  function reload() {
    const frame = frameRef.current
    if (frame) frame.src = frame.src
  }

  return (
    <div className="flex h-full flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <div
          className="flex items-center gap-1 rounded-lg border border-border p-0.5"
          role="radiogroup"
          aria-label={ta('preview.width')}
        >
          <DeviceButton
            active={device === 'desktop'}
            onClick={() => setDevice('desktop')}
            label={ta('preview.desktop')}
          >
            <Monitor className="size-4" aria-hidden />
          </DeviceButton>
          <DeviceButton
            active={device === 'mobile'}
            onClick={() => setDevice('mobile')}
            label={ta('preview.mobile')}
          >
            <Smartphone className="size-4" aria-hidden />
          </DeviceButton>
        </div>

        <button
          type="button"
          onClick={reload}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs text-texto-suave transition-colors hover:bg-creme hover:text-foreground"
        >
          <RefreshCw className="size-3.5" aria-hidden />{ta('preview.refresh')}</button>
      </div>

      <div
        ref={shellRef}
        className="relative flex-1 overflow-hidden rounded-xl border border-border bg-creme"
      >
        <iframe
          ref={frameRef}
          src="/admin/aparencia/preview"
          title={ta('preview.title')}
          // Segunda via do "pronto": se o READY do iframe se perder, o load
          // ainda dispara o envio do rascunho.
          onLoad={() => setReadyTick((n) => n + 1)}
          /*
            Sem `allow-top-navigation`: um clique num link da prévia navega o
            iframe, nunca a aba do painel. Não é isolamento de verdade — com
            `allow-same-origin` o frame poderia remover o próprio sandbox — mas
            aqui o conteúdo é nosso; o que se quer é justamente não perder a
            tela de Aparência num clique. O botão "Atualizar" volta à home.
          */
          sandbox="allow-same-origin allow-scripts"
          className="absolute left-0 top-0 origin-top-left border-0"
          style={{
            width: WIDTHS[device],
            // A altura cresce com a redução para preencher o painel.
            height: scale > 0 ? `${100 / scale}%` : '100%',
            transform: `scale(${scale})`,
          }}
        />
      </div>

      <p className="text-[0.6875rem] leading-snug text-texto-suave">
        Prévia com os seus produtos reais. Seções que dependem de outros dados
        (números da loja, arranjo do dia) aparecem como marcador.
      </p>
    </div>
  )
}

function DeviceButton({
  active,
  onClick,
  label,
  children,
}: {
  active: boolean
  onClick: () => void
  label: string
  children: React.ReactNode
}) {
  const ta = useTranslations('admin.appearance')
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={onClick}
      title={label}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs transition-colors',
        active
          ? 'bg-rosa-suave/60 text-bordo'
          : 'text-texto-suave hover:text-foreground',
      )}
    >
      {children}
      <span className="hidden sm:inline">{label}</span>
    </button>
  )
}
