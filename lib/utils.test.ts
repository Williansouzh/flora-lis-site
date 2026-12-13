import { describe, expect, it } from 'vitest'
import { cn } from './utils'

describe('cn', () => {
  it('keeps theme typography tokens next to a text colour', () => {
    expect(cn('text-micro', 'text-creme')).toBe('text-micro text-creme')
    expect(cn('text-nano tracking-caps', 'text-tinta')).toBe(
      'text-nano tracking-caps text-tinta',
    )
  })
  it('still lets the later size win over an earlier one', () => {
    expect(cn('text-sm', 'text-micro')).toBe('text-micro')
  })
})
