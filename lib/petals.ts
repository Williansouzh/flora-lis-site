/**
 * Física das pétalas que caem na confirmação do pedido.
 *
 * Fica separada do componente porque é a parte que precisa de teste: quantas
 * pétalas cada nível de animação permite, onde elas nascem e quando acabam. O
 * canvas só desenha o que esta função calcula.
 *
 * Nada aqui toca o DOM nem usa `Math.random()` direto — o sorteio entra por
 * parâmetro (`rand`), o que deixa o teste determinístico.
 */
import type { MotionLevel } from '@/types/brand-tone'

export interface Petal {
  x: number
  y: number
  /** Deriva horizontal base (px/s). O balanço senoidal soma por cima. */
  vx: number
  /** Velocidade de queda (px/s). */
  vy: number
  /** Meia-altura da pétala em px. */
  size: number
  rot: number
  vr: number
  /** Fase do "giro 3D" falso (achatamento no eixo Y). */
  flip: number
  sway: number
  phase: number
  /** Índice na paleta da loja. */
  color: number
  /** Atraso (s) antes de entrar na tela — escalona a queda. */
  delay: number
}

/** Largura abaixo da qual tratamos como celular (a maioria dos clientes). */
export const MOBILE_MAX_WIDTH = 640

/**
 * Quantas pétalas o nível de animação da loja permite.
 *
 * - `off` (tom Sóbrio, floricultura funerária): nenhuma. Movimento na tela lê
 *   como leviandade nesse contexto, então nem a exceção de "é só um instante".
 * - `subtle`: um sopro, poucas e lentas.
 * - `full`: queda cheia, mas com teto menor no celular — é onde o canvas custa
 *   mais bateria e onde mais gente vai ver.
 */
export function petalBudget(level: MotionLevel, viewportWidth: number): number {
  if (level === 'off') return 0
  if (level === 'subtle') return 6
  return viewportWidth < MOBILE_MAX_WIDTH ? 16 : 28
}

/** Fator de velocidade por nível: `subtle` cai mais devagar. */
export function speedFactor(level: MotionLevel): number {
  return level === 'subtle' ? 0.65 : 1
}

export function createPetals(
  count: number,
  width: number,
  height: number,
  paletteSize: number,
  rand: () => number = Math.random,
): Petal[] {
  const between = (a: number, b: number) => a + rand() * (b - a)
  const safePalette = Math.max(1, paletteSize)
  return Array.from({ length: Math.max(0, count) }, () => {
    const depth = rand() // 0 = longe, 1 = perto
    return {
      x: between(0, width),
      // Nasce acima da borda: a pétala "entra" em vez de aparecer do nada.
      y: between(-height * 0.12, -12),
      vx: between(-10, 24),
      vy: between(70, 130) * (0.6 + depth * 0.9),
      size: between(8, 14) * (0.7 + depth * 0.9),
      rot: between(0, Math.PI * 2),
      vr: between(-1.4, 1.4),
      flip: between(0, Math.PI * 2),
      sway: between(0.6, 1.5),
      phase: between(0, Math.PI * 2),
      color: Math.floor(rand() * safePalette),
      delay: between(0, 0.9),
    }
  })
}

/**
 * Avança a pétala `dt` segundos. `t` é o tempo total decorrido (s) e dá a fase
 * do balanço. Devolve `false` enquanto ela ainda espera o próprio atraso.
 */
export function stepPetal(
  p: Petal,
  dt: number,
  t: number,
  speed: number,
): boolean {
  if (t < p.delay) return false
  p.y += p.vy * speed * dt
  p.x += (p.vx + Math.sin(t * p.sway + p.phase) * 28) * dt
  p.rot += p.vr * dt
  p.flip += 1.7 * dt
  return true
}

/** Verdadeiro quando todas as pétalas já passaram da borda de baixo. */
export function allFallen(petals: readonly Petal[], height: number): boolean {
  return petals.every((p) => p.y > height + p.size * 2)
}

/**
 * Pétala que saiu pela borda volta ao topo, com posição e ritmo novos e sem
 * atraso. É o que torna a queda contínua (hero) em vez de única (confirmação).
 */
export function recyclePetal(
  p: Petal,
  width: number,
  height: number,
  rand: () => number = Math.random,
): void {
  const between = (a: number, b: number) => a + rand() * (b - a)
  p.x = between(-20, width)
  p.y = between(-height * 0.1, -12)
  p.vx = between(-10, 24)
  p.phase = between(0, Math.PI * 2)
  p.delay = 0
}
