/**
 * Dígitos verificadores de CPF e CNPJ: a mesma regra da API (`TaxDocument`). Sem ela o erro só apareceria no fim do checkout.
 * Pesos lidos da direita para a esquerda: CPF 2..11, CNPJ 2..9 em ciclo.
 */
export function isValidTaxDocument(value: string | undefined): boolean {
  const digits = (value ?? '').replace(/\D/g, '')
  if ((digits.length !== 11 && digits.length !== 14) || /^(\d)\1+$/.test(digits)) return false
  const cycle = digits.length === 11 ? 10 : 8
  return [digits.length - 2, digits.length - 1].every((position) => {
    let sum = 0
    for (let i = 0; i < position; i++) sum += Number(digits[i]) * (((position - 1 - i) % cycle) + 2)
    const rest = sum % 11
    return Number(digits[position]) === (rest < 2 ? 0 : 11 - rest)
  })
}
