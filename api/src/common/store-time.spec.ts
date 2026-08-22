import {
  FALLBACK_TIME_ZONE,
  instantAt,
  recentStoreDates,
  storeDate,
  storeDayRange,
  storeTimeZone,
  zoneOffsetMinutes,
} from './store-time';
import { runWithTenant } from './tenant-context';
import { tenantStoreFixture } from './tenant-context.fixture';

describe('store-time', () => {
  describe('storeTimeZone', () => {
    it('usa o fuso da loja no contexto', () => {
      const zone = runWithTenant(
        tenantStoreFixture({ timeZone: 'Europe/Lisbon' }),
        () => storeTimeZone(),
      );
      expect(zone).toBe('Europe/Lisbon');
    });

    it('cai no valor histórico fora de contexto de loja', () => {
      expect(storeTimeZone()).toBe(FALLBACK_TIME_ZONE);
      expect(FALLBACK_TIME_ZONE).toBe('America/Sao_Paulo');
    });
  });

  describe('storeDate', () => {
    it('resolve o dia no fuso da loja, não em UTC', () => {
      // 03:00 UTC de 02/03 ainda é 01/03 em São Paulo (UTC-3).
      const at = new Date('2026-03-02T02:00:00.000Z');
      expect(storeDate(at, 'America/Sao_Paulo')).toBe('2026-03-01');
      expect(storeDate(at, 'UTC')).toBe('2026-03-02');
    });
  });

  describe('zoneOffsetMinutes', () => {
    it('devolve minutos positivos para fuso atrás de UTC', () => {
      const at = new Date('2026-06-15T12:00:00.000Z');
      expect(zoneOffsetMinutes(at, 'America/Sao_Paulo')).toBe(180);
      expect(zoneOffsetMinutes(at, 'UTC')).toBe(0);
    });

    it('acompanha o horário de verão em vez de assumir offset fixo', () => {
      // Lisboa: UTC+0 no inverno, UTC+1 no verão.
      const winter = new Date('2026-01-15T12:00:00.000Z');
      const summer = new Date('2026-07-15T12:00:00.000Z');
      expect(zoneOffsetMinutes(winter, 'Europe/Lisbon')).toBe(0);
      expect(zoneOffsetMinutes(summer, 'Europe/Lisbon')).toBe(-60);
    });
  });

  describe('storeDayRange', () => {
    it('cobre exatamente 24h num fuso sem horário de verão', () => {
      const { start, end } = storeDayRange('2026-06-15', 'America/Sao_Paulo');
      expect(start.toISOString()).toBe('2026-06-15T03:00:00.000Z');
      expect(end.toISOString()).toBe('2026-06-16T03:00:00.000Z');
    });

    /*
     * O ponto desta suíte: com `-03:00` cravado, este caso saía errado. Um dia
     * de verão em Lisboa começa às 23:00 UTC do dia anterior.
     */
    it('respeita o horário de verão do fuso da loja', () => {
      const { start } = storeDayRange('2026-07-15', 'Europe/Lisbon');
      expect(start.toISOString()).toBe('2026-07-14T23:00:00.000Z');

      const winter = storeDayRange('2026-01-15', 'Europe/Lisbon');
      expect(winter.start.toISOString()).toBe('2026-01-15T00:00:00.000Z');
    });
  });

  describe('instantAt', () => {
    it('converte hora local da loja em instante UTC', () => {
      expect(instantAt('2026-06-15', 8, 0, 'America/Sao_Paulo').toISOString())
        .toBe('2026-06-15T11:00:00.000Z');
    });

    it('acerta o instante no dia da virada de horário de verão', () => {
      // Lisboa vira para UTC+1 em 29/03/2026 às 01:00 UTC.
      expect(instantAt('2026-03-29', 12, 0, 'Europe/Lisbon').toISOString())
        .toBe('2026-03-29T11:00:00.000Z');
    });
  });

  describe('recentStoreDates', () => {
    it('devolve os dias em ordem crescente', () => {
      const dates = recentStoreDates(3, 'America/Sao_Paulo');
      expect(dates).toHaveLength(3);
      expect([...dates].sort()).toEqual(dates);
      expect(dates[2]).toBe(storeDate(new Date(), 'America/Sao_Paulo'));
    });
  });
});
