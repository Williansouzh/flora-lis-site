import { describe, expect, it } from 'vitest'
import { availableOf, isSoldOut } from './product-availability'

describe('availableOf', () => {
  it('prefere a disponibilidade resolvida pela API', () => {
    expect(
      availableOf({
        stock: 10,
        availability: { onHand: 9, reserved: 4, available: 5, source: 'balance' },
      }),
    ).toBe(5)
  })

  it('cai no campo legado quando a API não mandou disponibilidade', () => {
    expect(availableOf({ stock: 7 })).toBe(7)
  })

  it('disponibilidade zero é respeitada, não confundida com ausência', () => {
    expect(
      availableOf({
        stock: 10,
        availability: { onHand: 10, reserved: 10, available: 0, source: 'balance' },
      }),
    ).toBe(0)
    expect(
      isSoldOut({
        stock: 10,
        availability: { onHand: 10, reserved: 10, available: 0, source: 'balance' },
      }),
    ).toBe(true)
  })

  it('produto sem estoque nem disponibilidade está esgotado', () => {
    expect(isSoldOut({ stock: 0 })).toBe(true)
    expect(isSoldOut({ stock: 2 })).toBe(false)
  })
})
