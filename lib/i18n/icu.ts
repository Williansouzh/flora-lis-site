/**
 * Nomes dos placeholders em profundidade 1 de uma mensagem ICU.
 *
 * Puro e isomórfico de propósito: o BFF usa na validação de escrita e o painel
 * usa para avisar ANTES de enviar. Espelha `icuPlaceholders` da API — as duas
 * pontas precisam concordar sobre o que conta como parâmetro, e uma
 * divergência deixaria passar exatamente o erro que a checagem existe para
 * pegar.
 *
 * Só o nível 1 importa: é o contrato com quem chama `t()`. O que está dentro
 * de um `plural` são formas da MESMA variável, não parâmetros novos.
 */
export function icuPlaceholders(message: string): Set<string> {
  const names = new Set<string>()
  let depth = 0
  let current = ''

  for (const char of message) {
    if (char === '{') {
      depth += 1
      if (depth === 1) {
        current = ''
        continue
      }
    } else if (char === '}') {
      depth -= 1
      if (depth < 0) throw new Error('chave "}" sem abertura')
      if (depth === 0 && current) {
        names.add(current.split(',')[0].trim())
        current = ''
      }
      continue
    }
    if (depth === 1) current += char
  }

  if (depth !== 0) throw new Error('chave "{" não fechada')
  return names
}

/** Diferença de placeholders entre o original e a tradução. */
export function placeholderDiff(
  baseline: string,
  translated: string,
): { missing: string[]; unexpected: string[] } {
  const expected = icuPlaceholders(baseline)
  const got = icuPlaceholders(translated)
  return {
    missing: [...expected].filter((name) => !got.has(name)),
    unexpected: [...got].filter((name) => !expected.has(name)),
  }
}
