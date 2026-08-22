import { currentTenant } from './tenant-context';

/**
 * O relógio DA LOJA.
 *
 * Tudo aqui responde a uma pergunta de negócio — "em que dia da loja isso
 * aconteceu?", "já passou do prazo?" — e nenhuma delas depende de quem está
 * lendo. O fuso do servidor (UTC no container) e o do navegador do visitante
 * são ambos errados: um relatório de vendas tem que fechar o dia no relógio da
 * floricultura, senão o mesmo pedido cai em dias diferentes conforme quem abre
 * a tela, e as comparações históricas deixam de bater.
 *
 * Antes desta unificação, o cálculo de offset estava reimplementado em três
 * lugares e um quarto ponto assumia `-03:00` fixo — correto para o Brasil,
 * silenciosamente errado para qualquer fuso com horário de verão.
 */

/** Usado só onde não há tenant no contexto (script, cron sem loja, teste). */
export const FALLBACK_TIME_ZONE = 'America/Sao_Paulo';

/** Fuso da loja no contexto atual. */
export function storeTimeZone(): string {
  return currentTenant()?.timeZone ?? FALLBACK_TIME_ZONE;
}

/**
 * Dia local da loja em `YYYY-MM-DD`. `en-CA` porque seu formato numérico já é
 * ISO — evita montar a string a partir de partes.
 */
export function storeDate(
  at: Date = new Date(),
  timeZone: string = storeTimeZone(),
): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone }).format(at);
}

/**
 * Quanto o fuso está ATRÁS de UTC, em minutos positivos (São Paulo devolve
 * 180). Consultado no instante de referência, e não assumido: é o que faz o
 * horário de verão ser respeitado em vez de ignorado.
 */
export function zoneOffsetMinutes(
  reference: Date,
  timeZone: string = storeTimeZone(),
): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour12: false,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
      .formatToParts(reference)
      .filter((part) => part.type !== 'literal')
      .map((part) => [part.type, Number(part.value)]),
  ) as Record<string, number>;

  // `hour` 24 aparece em alguns runtimes para meia-noite; Date.UTC normaliza.
  const asUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour % 24,
    parts.minute,
    parts.second,
  );
  return Math.round((reference.getTime() - asUtc) / 60_000);
}

/**
 * Instante UTC de `YYYY-MM-DDTHH:mm` no fuso da loja.
 *
 * Resolve o offset em duas passadas: a primeira estima com o offset do
 * instante ingênuo, a segunda corrige se aquele instante caiu do outro lado de
 * uma virada de horário de verão. Sem a segunda passada, uma janela de entrega
 * no dia da virada erra em uma hora.
 */
export function instantAt(
  date: string,
  hour: number,
  minute = 0,
  timeZone: string = storeTimeZone(),
): Date {
  const [year, month, day] = date.split('-').map(Number);
  const naive = Date.UTC(year, month - 1, day, hour, minute, 0);
  const first = naive + zoneOffsetMinutes(new Date(naive), timeZone) * 60_000;
  const second = naive + zoneOffsetMinutes(new Date(first), timeZone) * 60_000;
  return new Date(second);
}

/** Intervalo UTC `[início, fim)` que corresponde ao dia local da loja. */
export function storeDayRange(
  date: string,
  timeZone: string = storeTimeZone(),
): { start: Date; end: Date } {
  const start = instantAt(date, 0, 0, timeZone);
  const end = instantAt(date, 24, 0, timeZone);
  return { start, end };
}

/** Os `days` últimos dias locais da loja, do mais antigo ao mais recente. */
export function recentStoreDates(
  days: number,
  timeZone: string = storeTimeZone(),
): string[] {
  const dates: string[] = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    dates.push(
      storeDate(new Date(Date.now() - offset * 24 * 60 * 60 * 1000), timeZone),
    );
  }
  return dates;
}
