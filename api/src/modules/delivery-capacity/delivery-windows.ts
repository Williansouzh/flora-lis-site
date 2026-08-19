/**
 * Janelas de entrega e o relógio da loja.
 *
 * O horário de início existe para responder "já passou do prazo?" — e essa
 * pergunta só faz sentido no fuso da loja. A plataforma é brasileira (PIX,
 * CEP, pt-BR), então o fuso é fixo aqui em vez de virar mais um campo de
 * configuração que ninguém preenche certo.
 */
export const STORE_TIME_ZONE = 'America/Sao_Paulo';

export const DELIVERY_WINDOWS = ['manha', 'tarde', 'noite'] as const;
export type DeliveryWindow = (typeof DELIVERY_WINDOWS)[number];

/** Hora de início de cada janela, no fuso da loja. */
export const WINDOW_START_HOUR: Record<DeliveryWindow, number> = {
  manha: 8,
  tarde: 13,
  noite: 18,
};

/** Data `YYYY-MM-DD` válida no calendário (rejeita 2026-02-31). */
export function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/**
 * Dia da semana (0 = domingo) da data no fuso da loja. Usa componentes de
 * data puros para não escorregar um dia por causa de UTC.
 */
export function weekdayOf(date: string): number {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

/**
 * Instante em que a janela começa, no fuso da loja. O offset é consultado no
 * próprio dia — é o que faz o horário de verão (se voltar) ser respeitado em
 * vez de assumido.
 */
export function windowStartAt(date: string, window: DeliveryWindow): Date {
  const [year, month, day] = date.split('-').map(Number);
  const hour = WINDOW_START_HOUR[window];
  const naive = Date.UTC(year, month - 1, day, hour, 0, 0);
  const offsetMinutes = timeZoneOffsetMinutes(new Date(naive));
  return new Date(naive + offsetMinutes * 60_000);
}

/** Prazo final de pedido para a janela, dado o corte em minutos. */
export function cutoffAt(
  date: string,
  window: DeliveryWindow,
  cutoffMinutes: number,
): Date {
  return new Date(
    windowStartAt(date, window).getTime() - cutoffMinutes * 60_000,
  );
}

/**
 * Quanto o fuso da loja está atrás de UTC, em minutos positivos (São Paulo,
 * UTC-3, devolve 180).
 */
function timeZoneOffsetMinutes(reference: Date): number {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: STORE_TIME_ZONE,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const parts = Object.fromEntries(
    formatter
      .formatToParts(reference)
      .filter((part) => part.type !== 'literal')
      .map((part) => [part.type, Number(part.value)]),
  ) as Record<string, number>;
  const asUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour === 24 ? 0 : parts.hour,
    parts.minute,
    parts.second,
  );
  return (reference.getTime() - asUtc) / 60_000;
}
