import { DEFAULT_LOCALE } from './i18n/locales';
import type { TenantStore } from './tenant-context';

/**
 * Fixture de `TenantStore` para testes. **Não usar em código de produção** —
 * lá o contexto vem sempre de `tenantStoreOf(documento)`.
 *
 * Existe para que um teste de escopo de tenant ou de autorização não precise
 * declarar região, moeda e fuso que não têm nada a ver com o que ele verifica.
 * Um teste que se importa com o eixo de mercado sobrescreve o campo:
 *
 *   tenantStoreFixture({ slug: 'lisboa', currency: 'EUR', timeZone: 'Europe/Lisbon' })
 */
export function tenantStoreFixture(
  overrides: Partial<TenantStore> = {},
): TenantStore {
  return {
    tenantId: '507f1f77bcf86cd799439011',
    slug: 'loja-teste',
    name: 'Loja de Teste',
    plan: 'pro',
    region: 'BR',
    currency: 'BRL',
    timeZone: 'America/Sao_Paulo',
    defaultLocale: DEFAULT_LOCALE,
    ...overrides,
  };
}
