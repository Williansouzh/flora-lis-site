'use client'

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ElementType,
  type ReactNode,
} from 'react'
import { cn } from '@/lib/utils'

/**
 * Revela o conteúdo ao entrar na viewport (fade + subida de 40px).
 *
 * IntersectionObserver nativo em vez de uma biblioteca de animação: o efeito é
 * uma transição CSS de opacity/transform (ver `globals.css`), então o JS só
 * precisa alternar um atributo — não vale 35KB de bundle nem transformar as
 * seções da home em client components. Só ESTE wrapper roda no cliente; os
 * filhos continuam renderizados no servidor.
 *
 * Degradação: sem JS (ou sem IntersectionObserver) o `data-reveal-ready` nunca
 * é marcado no <html> e o conteúdo permanece visível, sem animação.
 */
interface ScrollRevealProps {
  children: ReactNode
  className?: string
  /** Atraso em ms — escalona itens irmãos de um grid. */
  delay?: number
  /** Tag renderizada (default `div`); use `li`/`article` conforme o contexto. */
  as?: ElementType
  /**
   * `fade` (padrão) sobe o conteúdo com opacidade; `clip` revela por cortina
   * (clip-path de baixo para cima) — usado em fotografia, onde o fade some com
   * a imagem e a cortina mantém o peso visual do bloco.
   */
  variant?: 'fade' | 'clip'
}

let readyMarked = false

/*
 * "Revelar na hora" (sem IO ou com motion reduzido) como external store em vez
 * de setState dentro do efeito: o snapshot do servidor é `false` (conteúdo
 * SSR permanece visível pela degradação via `data-reveal-ready`) e o cliente
 * lê a media query — inclusive reagindo se a preferência mudar em tempo real.
 */
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'
const subscribeMotionPreference = (onChange: () => void) => {
  const mq = window.matchMedia(REDUCED_MOTION_QUERY)
  mq.addEventListener('change', onChange)
  return () => mq.removeEventListener('change', onChange)
}
const useInstantReveal = () =>
  useSyncExternalStore(
    subscribeMotionPreference,
    () =>
      typeof IntersectionObserver === 'undefined' ||
      window.matchMedia(REDUCED_MOTION_QUERY).matches,
    () => false,
  )

export function ScrollReveal({
  children,
  className,
  delay = 0,
  as: Tag = 'div',
  variant = 'fade',
}: ScrollRevealProps) {
  const ref = useRef<HTMLElement>(null)
  const [revealed, setRevealed] = useState(false)
  // Sem suporte a IO (ou com motion reduzido) revela imediatamente.
  const instantReveal = useInstantReveal()
  const visible = revealed || instantReveal

  useEffect(() => {
    // Marca o <html> uma única vez: é o que "liga" o estado inicial oculto no
    // CSS. Feito aqui (e não no layout) para que o conteúdo só possa ser
    // escondido quando existe JS capaz de revelá-lo de volta.
    if (!readyMarked && typeof IntersectionObserver !== 'undefined') {
      document.documentElement.setAttribute('data-reveal-ready', '')
      readyMarked = true
    }

    const el = ref.current
    if (!el || instantReveal) return

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        setRevealed(true)
        observer.disconnect() // revela uma vez só; não re-esconde ao subir
      },
      { threshold: 0.15, rootMargin: '0px 0px -40px 0px' },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [instantReveal])

  return (
    <Tag
      ref={ref}
      data-reveal={variant === 'clip' ? 'clip' : ''}
      data-visible={visible ? 'true' : undefined}
      style={delay ? { transitionDelay: `${delay}ms` } : undefined}
      className={cn(className)}
    >
      {children}
    </Tag>
  )
}
