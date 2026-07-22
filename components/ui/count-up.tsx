'use client'

import { useEffect, useRef, useState } from 'react'

/**
 * Conta de 0 até `value` quando o número entra na viewport.
 *
 * Acessibilidade: o valor FINAL é renderizado no HTML e o elemento é
 * `aria-hidden` durante a contagem — leitor de tela nunca lê a sequência de
 * números intermediários, que seria ruído puro. Sem JS, sem
 * IntersectionObserver ou com `prefers-reduced-motion`, o número aparece
 * pronto: a animação é enfeite, o dado é o conteúdo.
 */
interface CountUpProps {
  value: number
  /** Casas decimais (a nota média usa 1). */
  decimals?: number
  /** Duração da contagem em ms. */
  duration?: number
  /** Atraso antes de começar — escalona blocos vizinhos. */
  delay?: number
}

const format = (n: number, decimals: number) =>
  n.toLocaleString('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })

export function CountUp({
  value,
  decimals = 0,
  duration = 1600,
  delay = 0,
}: CountUpProps) {
  const ref = useRef<HTMLSpanElement>(null)
  const [display, setDisplay] = useState(value)
  const [counting, setCounting] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return

    if (
      typeof IntersectionObserver === 'undefined' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return
    }

    let raf = 0
    let timer: ReturnType<typeof setTimeout>

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        observer.disconnect()

        setDisplay(0)
        setCounting(true)

        timer = setTimeout(() => {
          const start = performance.now()
          const tick = (now: number) => {
            const t = Math.min(1, (now - start) / duration)
            // easeOutExpo: acelera e desacelera no fim, o que faz o número
            // "assentar" em vez de parar seco.
            const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t)
            setDisplay(value * eased)
            if (t < 1) {
              raf = requestAnimationFrame(tick)
            } else {
              setDisplay(value)
              setCounting(false)
            }
          }
          raf = requestAnimationFrame(tick)
        }, delay)
      },
      { threshold: 0.5 },
    )

    observer.observe(el)
    return () => {
      observer.disconnect()
      clearTimeout(timer)
      if (raf) cancelAnimationFrame(raf)
    }
  }, [value, duration, delay])

  return (
    <span ref={ref}>
      {/* Durante a contagem o texto é decorativo; o valor real fica no
          conteúdo acessível abaixo, sempre correto. */}
      <span aria-hidden>{format(display, decimals)}</span>
      {counting && <span className="sr-only">{format(value, decimals)}</span>}
    </span>
  )
}
