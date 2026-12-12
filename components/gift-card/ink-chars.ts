/**
 * Identidade de cada letra da mensagem, para o efeito de "tinta secando".
 *
 * O React reaproveita um elemento quando a chave se mantém. Se a chave fosse o
 * ÍNDICE da letra, inserir uma palavra no meio da frase deslocaria todas as
 * seguintes, e quem animaria seria a última letra, não a digitada. Aqui cada
 * letra ganha um id na hora em que aparece e o mantém enquanto existir: só o
 * trecho realmente novo nasce (e anima).
 */

export interface InkChar {
  id: number
  ch: string
}

export interface InkState {
  text: string
  chars: InkChar[]
  nextId: number
}

/** Estado inicial: as letras que já estavam lá ao abrir não animam. */
export function initialInk(text: string): InkState {
  const chars = Array.from(text).map((ch, id) => ({ id, ch }))
  return { text, chars, nextId: chars.length }
}

/**
 * Aplica a nova versão do texto mantendo os ids do prefixo e do sufixo comuns.
 * Cobre digitar, apagar, colar e substituir uma seleção — tudo vira "um trecho
 * do meio trocado".
 */
export function nextInk(state: InkState, text: string): InkState {
  if (state.text === text) return state
  const prev = state.chars
  const next = Array.from(text)
  let start = 0
  while (start < prev.length && start < next.length && prev[start].ch === next[start]) start++
  let endPrev = prev.length
  let endNext = next.length
  while (endPrev > start && endNext > start && prev[endPrev - 1].ch === next[endNext - 1]) {
    endPrev--
    endNext--
  }
  let nextId = state.nextId
  const inserted = next.slice(start, endNext).map((ch) => ({ id: nextId++, ch }))
  return {
    text,
    chars: [...prev.slice(0, start), ...inserted, ...prev.slice(endPrev)],
    nextId,
  }
}

export interface InkWord<T extends { ch: string } = InkChar> {
  chars: T[]
}

/**
 * Quebra em linhas (`\n`) e palavras, cada palavra levando o espaço que a
 * segue. A palavra é o bloco que não pode partir ao meio no fim da linha.
 */
export function inkLines<T extends { ch: string }>(chars: T[]): InkWord<T>[][] {
  const lines: InkWord<T>[][] = [[]]
  let word: T[] = []
  const flush = () => {
    if (word.length) lines[lines.length - 1].push({ chars: word })
    word = []
  }
  for (const char of chars) {
    if (char.ch === '\n') {
      flush()
      lines.push([])
      continue
    }
    word.push(char)
    if (char.ch === ' ') flush()
  }
  flush()
  return lines
}
