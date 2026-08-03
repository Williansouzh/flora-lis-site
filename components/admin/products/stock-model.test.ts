import { describe, expect, it } from 'vitest'
import { daysUntil, INITIAL_STOCK_FORM, stockPayload } from './stock-model'

describe('stock model', () => {
  it.each([
    ['', 'Informe uma quantidade inteira positiva.'], ['0', 'Informe uma quantidade inteira positiva.'],
    ['-1', 'Informe uma quantidade inteira positiva.'], ['1.5', 'Informe uma quantidade inteira positiva.'],
  ])('rejects invalid non-adjustment amount %s', (amount, error) => {
    expect(stockPayload({ ...INITIAL_STOCK_FORM, amount })).toEqual({ ok: false, error })
  })

  it('requires a non-zero integer adjustment', () => {
    expect(stockPayload({ ...INITIAL_STOCK_FORM, action: 'adjust', amount: '0' })).toMatchObject({ ok: false })
    expect(stockPayload({ ...INITIAL_STOCK_FORM, action: 'adjust', amount: '-2', note: 'Inventário' })).toEqual({
      ok: true, body: { action: 'adjust', delta: -2, note: 'Inventário' },
    })
  })

  it('builds restock metadata without serializing empty optional fields', () => {
    expect(stockPayload({ ...INITIAL_STOCK_FORM, amount: '10' })).toEqual({ ok: true, body: {
      action: 'restock', quantity: 10, note: '', expiresAt: undefined, cost: undefined,
    } })
    expect(stockPayload({ ...INITIAL_STOCK_FORM, amount: '5', expiresAt: '2026-08-20', cost: '1500' })).toEqual({
      ok: true, body: { action: 'restock', quantity: 5, note: '', expiresAt: '2026-08-20', cost: 1500 },
    })
  })

  it.each(['-1', '1.5', 'invalid'])('rejects invalid cent cost %s', (cost) => {
    expect(stockPayload({ ...INITIAL_STOCK_FORM, amount: '2', cost })).toEqual({
      ok: false, error: 'Informe um custo inteiro em centavos.',
    })
  })

  it('builds a loss payload and calculates ceiling calendar distance', () => {
    expect(stockPayload({ ...INITIAL_STOCK_FORM, action: 'loss', amount: '3', note: 'Murchas' })).toEqual({
      ok: true, body: { action: 'loss', quantity: 3, note: 'Murchas' },
    })
    expect(daysUntil('2026-08-04T12:00:00.000Z', Date.parse('2026-08-03T13:00:00.000Z'))).toBe(1)
  })
})
