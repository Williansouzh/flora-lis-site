import { runWithTenant } from '../tenant-context';
import { tenantStoreFixture } from '../tenant-context.fixture';
import {
  formatDate,
  formatMoney,
  localeForRecipient,
  readerContext,
} from './locale-context';

describe('localeForRecipient', () => {
  it('a escolha da pessoa vence o padrão da loja', () => {
    expect(localeForRecipient({ locale: 'en-US' }, 'pt-BR')).toBe('en-US');
  });

  it('sem escolha, vale o idioma da loja', () => {
    expect(localeForRecipient({ locale: null }, 'es-419')).toBe('es-419');
    expect(localeForRecipient(null, 'es-419')).toBe('es-419');
  });

  it('cai no padrão da plataforma quando não há nem um nem outro', () => {
    expect(localeForRecipient(null, null)).toBe('pt-BR');
  });

  it('ignora valor inválido em vez de propagá-lo', () => {
    expect(localeForRecipient({ locale: 'klingon' }, 'en-US')).toBe('en-US');
  });
});

describe('readerContext', () => {
  it('usa a loja do contexto para moeda, fuso e nome', () => {
    const ctx = runWithTenant(
      tenantStoreFixture({
        name: 'Flor de Lisboa',
        currency: 'EUR',
        timeZone: 'Europe/Lisbon',
        defaultLocale: 'pt-BR',
      }),
      () => readerContext(),
    );

    expect(ctx).toMatchObject({
      currency: 'EUR',
      timeZone: 'Europe/Lisbon',
      storeName: 'Flor de Lisboa',
      locale: 'pt-BR',
    });
  });

  /*
   * O teste que trava a separação dos eixos: quem lê escolheu inglês, a loja
   * cobra em euro. Nenhuma conversão acontece — só a apresentação muda.
   */
  it('idioma do destinatário e moeda da loja são independentes', () => {
    const ctx = runWithTenant(
      tenantStoreFixture({ currency: 'EUR', defaultLocale: 'pt-BR' }),
      () => readerContext('en-US'),
    );

    expect(ctx.locale).toBe('en-US');
    expect(ctx.currency).toBe('EUR');
    expect(formatMoney(123456, ctx)).toContain('€');
    expect(formatMoney(123456, ctx)).toContain('1,234.56');
  });

  it('formata a data no fuso DA LOJA', () => {
    const ctx = runWithTenant(
      tenantStoreFixture({ timeZone: 'America/Sao_Paulo' }),
      () => readerContext(),
    );
    // 02:00 UTC de 02/03 ainda é 01/03 em São Paulo.
    expect(formatDate('2026-03-02T02:00:00.000Z', ctx)).toBe('01/03/2026');
  });

  it('fora de contexto de loja, mantém os valores históricos', () => {
    const ctx = readerContext();
    expect(ctx).toMatchObject({
      locale: 'pt-BR',
      currency: 'BRL',
      timeZone: 'America/Sao_Paulo',
    });
  });
});
