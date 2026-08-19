import {
  cutoffAt,
  isCalendarDate,
  weekdayOf,
  windowStartAt,
} from './delivery-windows';

describe('calendário de entrega', () => {
  it('aceita data válida e recusa data impossível', () => {
    expect(isCalendarDate('2026-05-10')).toBe(true);
    expect(isCalendarDate('2026-02-31')).toBe(false);
    expect(isCalendarDate('10/05/2026')).toBe(false);
    expect(isCalendarDate('2026-13-01')).toBe(false);
  });

  it('descobre o dia da semana sem escorregar por causa de UTC', () => {
    // 2026-05-10 é domingo (Dia das Mães).
    expect(weekdayOf('2026-05-10')).toBe(0);
    expect(weekdayOf('2026-05-11')).toBe(1);
  });

  it('começa a janela no horário da loja, não em UTC', () => {
    // Manhã começa 08:00 em São Paulo (UTC-3) = 11:00Z.
    expect(windowStartAt('2026-05-10', 'manha').toISOString()).toBe(
      '2026-05-10T11:00:00.000Z',
    );
    expect(windowStartAt('2026-05-10', 'noite').toISOString()).toBe(
      '2026-05-10T21:00:00.000Z',
    );
  });

  it('o corte é contado para trás a partir do início da janela', () => {
    expect(cutoffAt('2026-05-10', 'tarde', 120).toISOString()).toBe(
      '2026-05-10T14:00:00.000Z',
    );
    expect(cutoffAt('2026-05-10', 'tarde', 0).toISOString()).toBe(
      '2026-05-10T16:00:00.000Z',
    );
  });

  it('corte maior que um dia atravessa a data corretamente', () => {
    expect(cutoffAt('2026-05-10', 'manha', 24 * 60).toISOString()).toBe(
      '2026-05-09T11:00:00.000Z',
    );
  });
});
