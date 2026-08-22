/**
 * Janelas de entrega e o relógio da loja.
 *
 * O horário de início existe para responder "já passou do prazo?" — e essa
 * pergunta só faz sentido no fuso DA LOJA. Não é apresentação: é regra de
 * negócio, e por isso não segue nem o fuso do servidor (UTC no container) nem
 * o de quem está lendo. Um lojista viajando precisa ver o prazo da loja dele.
 *
 * O fuso vem de `tenant.timeZone` via contexto. O default abaixo é só a rede
 * de segurança para caminhos sem tenant aberto (script, teste) e vale o mesmo
 * valor que era constante aqui antes — nenhuma loja muda de comportamento.
 */
import { instantAt, storeTimeZone } from 'src/common/store-time';

export { storeTimeZone };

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
export function windowStartAt(
  date: string,
  window: DeliveryWindow,
  timeZone: string = storeTimeZone(),
): Date {
  return instantAt(date, WINDOW_START_HOUR[window], 0, timeZone);
}

/** Prazo final de pedido para a janela, dado o corte em minutos. */
export function cutoffAt(
  date: string,
  window: DeliveryWindow,
  cutoffMinutes: number,
  timeZone: string = storeTimeZone(),
): Date {
  return new Date(
    windowStartAt(date, window, timeZone).getTime() - cutoffMinutes * 60_000,
  );
}

