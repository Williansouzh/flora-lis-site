import { describe, expect, it } from 'vitest'
import { posterTime } from './capture-poster'

describe('posterTime', () => {
  it('pega um quadro depois do início, sem passar do meio do vídeo', () => {
    expect(posterTime(20)).toBe(4)
    expect(posterTime(1)).toBe(0.3)
    expect(posterTime(0.5)).toBe(0.25)
  })
})
