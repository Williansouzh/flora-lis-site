/**
 * Interpolação de `{nome}` no CLIENTE, sem o runtime ICU.
 *
 * A vitrine resolve texto no servidor (ADR-0010), mas alguns valores só
 * existem depois da hidratação: a taxa da zona que o cliente escolheu, o cupom
 * que ele digitou, o nome que ele escreveu no cartão. O servidor não tem como
 * saber nenhum deles.
 *
 * A alternativa seria passar uma FUNÇÃO já ligada ao tradutor — e foi o que eu
 * tinha feito. Não funciona: o objeto de labels atravessa a fronteira
 * server→client, e o React não serializa função. O erro é de runtime
 * ("Functions cannot be passed directly to Client Components"), então
 * typecheck, lint e teste de componente passam todos e a página quebra em
 * produção. Template + interpolação atravessa, porque é string.
 *
 * NÃO é um substituto do ICU: sem plural, sem `select`, sem formatação de
 * data. Para contagem existe `plural()`; para o resto, o servidor resolve.
 */
export function interpolate(
  template: string,
  values: Record<string, string | number>,
): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in values ? String(values[name]) : match,
  )
}

/**
 * Idem, preservando a ênfase `<b>` como marcação.
 *
 * Devolve as partes já separadas para quem chama montar o nó React. Fica em
 * módulo sem JSX de propósito: é usado por componentes de cliente, e um `.tsx`
 * aqui obrigaria quem só quer a string a carregar o runtime de JSX junto.
 */
export function interpolateParts(
  template: string,
  values: Record<string, string | number>,
): { text: string; bold: boolean }[] {
  /*
   * O TEMPLATE é dividido primeiro, e só depois cada parte é interpolada.
   * Na ordem inversa, um cupom chamado `<b>X</b>` viraria ênfase de verdade:
   * o valor é texto do usuário, a marcação é do catálogo, e só a segunda é
   * confiável.
   */
  return template
    .split(/(<b>.*?<\/b>)/g)
    .filter((part) => part !== '')
    .map((part) =>
      part.startsWith('<b>')
        ? { text: interpolate(part.slice(3, -4), values), bold: true }
        : { text: interpolate(part, values), bold: false },
    )
}
