import { describe, expect, it } from 'vitest'
import { minimumDeliveryDate } from './checkout-date'

describe('minimumDeliveryDate', () => {
  it('keeps today before the store cutoff', () => {
    expect(minimumDeliveryDate(new Date(2026, 7, 3, 15, 59), 16)).toBe('2026-08-03')
  })

  it('moves to tomorrow at the cutoff', () => {
    expect(minimumDeliveryDate(new Date(2026, 7, 3, 16, 0), 16)).toBe('2026-08-04')
  })

  it('rolls over month boundaries', () => {
    expect(minimumDeliveryDate(new Date(2026, 7, 31, 20, 0), 16)).toBe('2026-09-01')
  })
})
