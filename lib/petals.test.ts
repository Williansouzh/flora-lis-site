import { describe, expect, it } from 'vitest'
import {
  allFallen,
  createPetals,
  petalBudget,
  recyclePetal,
  speedFactor,
  stepPetal,
} from './petals'

/** Sorteio determinístico: sequência fixa, repetível entre execuções. */
function seeded(seed = 7) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return s / 2147483647
  }
}

describe('petalBudget', () => {
  it('não solta nenhuma pétala quando a loja desliga as animações', () => {
    expect(petalBudget('off', 390)).toBe(0)
    expect(petalBudget('off', 1440)).toBe(0)
  })

  it('usa poucas pétalas no nível sutil, em qualquer tela', () => {
    expect(petalBudget('subtle', 390)).toBe(6)
    expect(petalBudget('subtle', 1440)).toBe(6)
  })

  it('limita mais no celular do que no desktop quando a animação é cheia', () => {
    const phone = petalBudget('full', 390)
    const desktop = petalBudget('full', 1440)
    expect(phone).toBeGreaterThan(0)
    expect(phone).toBeLessThan(desktop)
  })
})

describe('speedFactor', () => {
  it('faz o nível sutil cair mais devagar que o cheio', () => {
    expect(speedFactor('subtle')).toBeLessThan(speedFactor('full'))
  })
})

describe('createPetals', () => {
  it('cria a quantidade pedida, todas acima da borda de cima', () => {
    const petals = createPetals(16, 390, 800, 4, seeded())
    expect(petals).toHaveLength(16)
    for (const p of petals) {
      expect(p.y).toBeLessThan(0)
      expect(p.x).toBeGreaterThanOrEqual(0)
      expect(p.x).toBeLessThanOrEqual(390)
    }
  })

  it('só escolhe cores que existem na paleta', () => {
    const petals = createPetals(60, 390, 800, 3, seeded(3))
    for (const p of petals) {
      expect(p.color).toBeGreaterThanOrEqual(0)
      expect(p.color).toBeLessThan(3)
    }
  })

  it('aguenta paleta vazia e contagem zero ou negativa', () => {
    expect(createPetals(0, 390, 800, 0)).toEqual([])
    expect(createPetals(-4, 390, 800, 2)).toEqual([])
    expect(createPetals(3, 390, 800, 0, seeded())[0].color).toBe(0)
  })

  it('é repetível com o mesmo sorteio', () => {
    expect(createPetals(5, 390, 800, 4, seeded(9))).toEqual(
      createPetals(5, 390, 800, 4, seeded(9)),
    )
  })
})

describe('stepPetal', () => {
  it('espera o atraso antes de começar a cair', () => {
    const [p] = createPetals(1, 390, 800, 2, seeded())
    const y0 = p.y
    expect(stepPetal(p, 0.016, p.delay / 2, 1)).toBe(false)
    expect(p.y).toBe(y0)
  })

  it('cai depois do atraso e mais devagar no fator reduzido', () => {
    const a = createPetals(1, 390, 800, 2, seeded())[0]
    const b = createPetals(1, 390, 800, 2, seeded())[0]
    const t = a.delay + 0.1
    stepPetal(a, 0.5, t, 1)
    stepPetal(b, 0.5, t, 0.5)
    expect(a.y).toBeGreaterThan(b.y)
  })
})

describe('allFallen', () => {
  it('só termina quando a última pétala passa da borda de baixo', () => {
    const petals = createPetals(4, 390, 800, 2, seeded())
    expect(allFallen(petals, 800)).toBe(false)
    for (const p of petals) p.y = 900
    expect(allFallen(petals, 800)).toBe(true)
    petals[2].y = 300
    expect(allFallen(petals, 800)).toBe(false)
  })

  it('considera vazio como terminado', () => {
    expect(allFallen([], 800)).toBe(true)
  })
})

describe('recyclePetal', () => {
  it('manda a pétala de volta para cima da tela, sem atraso', () => {
    const [p] = createPetals(1, 390, 800, 2, seeded())
    p.y = 950
    p.x = 400
    recyclePetal(p, 390, 800, seeded(5))
    expect(p.y).toBeLessThan(0)
    expect(p.x).toBeGreaterThanOrEqual(-20)
    expect(p.x).toBeLessThanOrEqual(390)
    expect(p.delay).toBe(0)
  })

  it('mantém o tamanho e a cor da pétala (só muda de lugar)', () => {
    const [p] = createPetals(1, 390, 800, 4, seeded())
    const { size, color, vy } = p
    recyclePetal(p, 390, 800, seeded(9))
    expect({ size: p.size, color: p.color, vy: p.vy }).toEqual({ size, color, vy })
  })
})
