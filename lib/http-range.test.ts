import { describe, expect, it } from 'vitest'
import { parseRange } from './http-range'

describe('parseRange', () => {
  it('sem cabeçalho ou com formato estranho, serve o arquivo todo', () => {
    expect(parseRange(null, 100)).toBeNull()
    expect(parseRange('items=0-5', 100)).toBeNull()
    expect(parseRange('bytes=-', 100)).toBeNull()
    expect(parseRange('bytes=0-5,10-20', 100)).toBeNull()
  })

  it('intervalo fechado, aberto e de sufixo', () => {
    expect(parseRange('bytes=0-9', 100)).toEqual({ start: 0, end: 9 })
    expect(parseRange('bytes=90-', 100)).toEqual({ start: 90, end: 99 })
    expect(parseRange('bytes=-10', 100)).toEqual({ start: 90, end: 99 })
  })

  it('limita o fim ao tamanho do arquivo', () => {
    expect(parseRange('bytes=50-5000', 100)).toEqual({ start: 50, end: 99 })
    expect(parseRange('bytes=-5000', 100)).toEqual({ start: 0, end: 99 })
  })

  it('início fora do arquivo ou invertido é inválido (416)', () => {
    expect(parseRange('bytes=100-', 100)).toBe('invalid')
    expect(parseRange('bytes=20-10', 100)).toBe('invalid')
    expect(parseRange('bytes=-0', 100)).toBe('invalid')
  })
})
