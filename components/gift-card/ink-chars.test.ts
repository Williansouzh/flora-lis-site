import { describe, expect, it } from 'vitest'
import { initialInk, inkLines, nextInk } from './ink-chars'

const ids = (state: ReturnType<typeof initialInk>) => state.chars.map((c) => c.id)
const text = (state: ReturnType<typeof initialInk>) => state.chars.map((c) => c.ch).join('')

describe('nextInk', () => {
  it('digitar no fim cria um id novo só para a letra nova', () => {
    const state = nextInk(initialInk('Oi'), 'Oi!')
    expect(ids(state)).toEqual([0, 1, 2])
    expect(state.nextId).toBe(3)
  })

  it('inserir no meio mantém os ids das letras seguintes', () => {
    const state = nextInk(initialInk('Oi Ana'), 'Oi, Ana')
    expect(text(state)).toBe('Oi, Ana')
    // "Oi" e " Ana" conservam os ids; só a vírgula é nova.
    expect(ids(state)).toEqual([0, 1, 6, 2, 3, 4, 5])
  })

  it('apagar não cria ids', () => {
    const state = nextInk(initialInk('Olá!'), 'Olá')
    expect(ids(state)).toEqual([0, 1, 2])
    expect(state.nextId).toBe(4)
  })

  it('substituir uma palavra renova só o trecho trocado', () => {
    const state = nextInk(initialInk('Feliz dia'), 'Feliz Natal')
    expect(text(state)).toBe('Feliz Natal')
    expect(ids(state).slice(0, 6)).toEqual([0, 1, 2, 3, 4, 5])
    expect(ids(state).slice(6).every((id) => id >= 9)).toBe(true)
  })

  it('o mesmo texto devolve o mesmo estado', () => {
    const state = initialInk('Oi')
    expect(nextInk(state, 'Oi')).toBe(state)
  })

  it('emoji conta como uma letra só', () => {
    const state = nextInk(initialInk('Oi'), 'Oi 🌹')
    expect(state.chars.at(-1)?.ch).toBe('🌹')
  })
})

describe('inkLines', () => {
  it('quebra linhas e palavras, com o espaço preso à palavra', () => {
    const lines = inkLines(initialInk('Oi Ana\nbeijos').chars)
    expect(lines.map((line) => line.map((w) => w.chars.map((c) => c.ch).join('')))).toEqual([
      ['Oi ', 'Ana'],
      ['beijos'],
    ])
  })

  it('linha vazia continua existindo', () => {
    expect(inkLines(initialInk('a\n\nb').chars)).toHaveLength(3)
  })
})
