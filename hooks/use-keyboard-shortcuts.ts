'use client'

import { useEffect } from 'react'

interface ShortcutOptions {
  productsCount: number
  onProduct: (index: number) => void
  onSearch: () => void
  onEscape: () => void
  onDiscount: () => void
  onLastQuantity: (delta: number) => void
  onEnter: () => void
  onHelp: () => void
}

export function useKeyboardShortcuts(options: ShortcutOptions) {
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const editing =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.getAttribute('contenteditable') === 'true'

      if (event.ctrlKey && event.key.toLowerCase() === 'd') {
        event.preventDefault()
        options.onDiscount()
        return
      }
      if (event.key === 'Escape') return options.onEscape()
      if (event.key === '/' && !editing) {
        event.preventDefault()
        return options.onSearch()
      }
      if (editing) return
      if (/^[1-9]$/.test(event.key)) {
        const index = Number(event.key) - 1
        if (index < options.productsCount) options.onProduct(index)
      } else if (event.key === '+') options.onLastQuantity(1)
      else if (event.key === '-') options.onLastQuantity(-1)
      else if (event.key === 'Enter') options.onEnter()
      else if (event.key === '?') options.onHelp()
    }
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [options])
}
