import type { Locale } from '@/types/i18n'

/**
 * Plural no CLIENTE, sem o runtime ICU.
 *
 * A vitrine resolve texto no servidor (ADR-0010), mas alguns números só
 * existem depois da hidratação — a quantidade no carrinho é o caso típico.
 * Mandar o `next-intl` ao cliente por causa deles custaria ~11,7 KB gzip a
 * todo visitante de toda loja.
 *
 * `Intl.PluralRules` é nativo, já está no browser e conhece as regras dos três
 * idiomas. O que falta é só escolher a forma e trocar o `#` — que é o que esta
 * função faz. Não é um substituto do ICU: não há `select`, nem aninhamento,
 * nem formatação de data. Para qualquer coisa além de contagem, o texto se
 * resolve no servidor.
 */
export type PluralForms = Partial<Record<Intl.LDMLPluralRule, string>> & {
  /** Obrigatória: é o piso quando a categoria do idioma não foi fornecida. */
  other: string
}

export function plural(
  locale: Locale,
  count: number,
  forms: PluralForms,
): string {
  const rule = new Intl.PluralRules(locale).select(count)
  const template = forms[rule] ?? forms.other
  // `#` é a mesma convenção do ICU — quem traduz não aprende uma segunda.
  return template.replaceAll('#', new Intl.NumberFormat(locale).format(count))
}
