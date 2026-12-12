'use client'

import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import type { GiftCardTemplateSnapshot } from '@/types/gift-card'
import { initialInk, inkLines, nextInk, type InkState } from './ink-chars'
import styles from './gift-card.module.css'

type Field = 'to' | 'message' | 'from'

export interface GiftCardLineLabels {
  /** "Para {name}," — o nome entra no lugar de `{name}`. */
  toLine: string
  /** "— {name}" */
  fromLine: string
}

interface Props {
  template: Pick<GiftCardTemplateSnapshot, 'finish' | 'textBox' | 'inkColor'>
  to: string
  message: string
  from: string
  labels: GiftCardLineLabels
  /** Sem animação: impressão, painel. */
  still?: boolean
  /** Cada valor novo reescreve a mensagem inteira, letra por letra. */
  replayToken?: number
  /** Espera antes de começar a reescrever (o cartão pode estar virando). */
  replayDelayMs?: number
}

/** Tamanho da letra em cqw (% da largura do cartão): igual na tela e no papel. */
const FONT_RANGE = {
  printed: { min: 3.2, max: 7.2 },
  handwritten: { min: 4.4, max: 10 },
} as const

const FONT_FAMILY = {
  printed: 'var(--font-garamond), Georgia, serif',
  handwritten: 'var(--font-caveat), "Segoe Script", cursive',
} as const

/** Intervalo entre letras ao reescrever. */
const STROKE_MS = 34

interface RenderChar {
  key: string
  ch: string
  className?: string
  delayMs?: number
}

interface InkFields {
  to: InkState
  message: InkState
  from: InkState
  /** Ids abaixo disto já estavam lá ao abrir: não animam. */
  initial: Record<Field, number>
  replayToken: number
  /** Ids abaixo disto existiam quando a reescrita começou: animam em sequência. */
  marks: Record<Field, number>
}

function splitTemplate(template: string): [string, string] {
  const [before, after = ''] = template.split('{name}')
  return [before, after]
}

/**
 * A mensagem no verso do cartão, dentro da área que a loja marcou.
 *
 * A letra começa no maior tamanho e diminui até caber (busca binária medindo o
 * DOM). O tamanho fica em `cqw`, então a mesma conta vale para a prévia de
 * 300 px e para a impressão em 100 mm.
 */
export function GiftCardMessage({
  template,
  to,
  message,
  from,
  labels,
  still = false,
  replayToken = 0,
  replayDelayMs = 0,
}: Props) {
  const boxRef = useRef<HTMLDivElement>(null)

  // Ajuste de estado durante o render quando o texto muda (padrão do React
  // para "derivar de uma prop"): sem efeito, sem quadro intermediário.
  const [ink, setInk] = useState<InkFields>(() => ({
    to: initialInk(to),
    message: initialInk(message),
    from: initialInk(from),
    initial: {
      to: Array.from(to).length,
      message: Array.from(message).length,
      from: Array.from(from).length,
    },
    replayToken,
    marks: { to: 0, message: 0, from: 0 },
  }))
  if (
    ink.to.text !== to ||
    ink.message.text !== message ||
    ink.from.text !== from ||
    ink.replayToken !== replayToken
  ) {
    const next = {
      ...ink,
      to: nextInk(ink.to, to),
      message: nextInk(ink.message, message),
      from: nextInk(ink.from, from),
    }
    if (ink.replayToken !== replayToken) {
      next.replayToken = replayToken
      next.marks = { to: next.to.nextId, message: next.message.nextId, from: next.from.nextId }
    }
    setInk(next)
  }

  const { finish, textBox, inkColor } = template
  const range = FONT_RANGE[finish]

  useLayoutEffect(() => {
    const box = boxRef.current
    if (!box) return
    let cancelled = false
    const fits = (size: number) => {
      box.style.fontSize = `${size}cqw`
      return box.scrollHeight <= box.clientHeight + 1
    }
    const fit = () => {
      if (cancelled) return
      if (fits(range.max)) return
      let lo: number = range.min
      let hi: number = range.max
      for (let i = 0; i < 9; i++) {
        const mid = (lo + hi) / 2
        if (fits(mid)) lo = mid
        else hi = mid
      }
      box.style.fontSize = `${lo}cqw`
    }
    fit()
    // A fonte manuscrita pode chegar depois do primeiro desenho.
    void document.fonts?.ready.then(fit)
    return () => {
      cancelled = true
    }
  }, [to, message, from, finish, range.min, range.max, textBox.w, textBox.h, labels.toLine, labels.fromLine])

  // Sequência global de letras, para a reescrita seguir a ordem de leitura.
  let sequence = 0
  const replaying = !still && ink.replayToken > 0

  const fieldChars = (field: Field): RenderChar[] =>
    ink[field].chars.map((char) => {
      const index = sequence++
      if (still) return { key: `${field}-${char.id}`, ch: char.ch }
      const key = `${ink.replayToken}-${field}-${char.id}`
      if (replaying) {
        const inBatch = char.id < ink.marks[field]
        return {
          key,
          ch: char.ch,
          className: styles.ink,
          delayMs: inBatch ? replayDelayMs + index * STROKE_MS : 0,
        }
      }
      return {
        key,
        ch: char.ch,
        className: char.id >= ink.initial[field] ? styles.ink : undefined,
      }
    })

  const staticChars = (text: string, prefix: string): RenderChar[] =>
    Array.from(text).map((ch, i) => {
      const index = sequence++
      return {
        key: `${ink.replayToken}-${prefix}-${i}`,
        ch,
        ...(replaying ? { className: styles.ink, delayMs: replayDelayMs + index * STROKE_MS } : {}),
      }
    })

  const blocks: { key: string; style?: CSSProperties; chars: RenderChar[] }[] = []
  if (to.trim()) {
    const [before, after] = splitTemplate(labels.toLine)
    blocks.push({
      key: 'to',
      style: { marginBottom: '0.55em' },
      chars: [...staticChars(before, 'to-a'), ...fieldChars('to'), ...staticChars(after, 'to-b')],
    })
  }
  blocks.push({ key: 'message', chars: fieldChars('message') })
  if (from.trim()) {
    const [before, after] = splitTemplate(labels.fromLine)
    blocks.push({
      key: 'from',
      style: { marginTop: '0.7em', textAlign: 'right' },
      chars: [...staticChars(before, 'from-a'), ...fieldChars('from'), ...staticChars(after, 'from-b')],
    })
  }

  return (
    <div
      ref={boxRef}
      className={styles.messageBox}
      style={{
        left: `${textBox.x}%`,
        top: `${textBox.y}%`,
        width: `${textBox.w}%`,
        height: `${textBox.h}%`,
        color: inkColor,
        fontFamily: FONT_FAMILY[finish],
      }}
    >
      {blocks.map((block) => (
        <div key={block.key} style={block.style}>
          {inkLines(block.chars).map((line, lineIndex) => (
            <div key={lineIndex} style={{ minHeight: '1.22em' }}>
              {line.map((word) => (
                <span key={word.chars[0].key} className={styles.word}>
                  {word.chars.map((char) => (
                    <span
                      key={char.key}
                      className={char.className ? `${styles.ch} ${char.className}` : styles.ch}
                      style={char.delayMs ? { animationDelay: `${char.delayMs}ms` } : undefined}
                    >
                      {char.ch}
                    </span>
                  ))}
                </span>
              ))}
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}
