/** Primeira data selecionável, respeitando o cutoff local da loja. */
export function minimumDeliveryDate(now: Date, cutoffHour: number): string {
  const minimum = new Date(now)
  if (now.getHours() >= cutoffHour) minimum.setDate(minimum.getDate() + 1)
  return minimum.toISOString().split('T')[0]
}
