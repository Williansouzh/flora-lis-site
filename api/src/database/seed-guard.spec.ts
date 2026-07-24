import { assertProductionSeedIsExplicit } from './seed-guard';

describe('assertProductionSeedIsExplicit', () => {
  it('permite seed de desenvolvimento sem flag', () => {
    expect(() =>
      assertProductionSeedIsExplicit({ NODE_ENV: 'development' }),
    ).not.toThrow();
  });

  it('bloqueia produção sem habilitação explícita', () => {
    expect(() =>
      assertProductionSeedIsExplicit({ NODE_ENV: 'production' }),
    ).toThrow('Seed bloqueado em produção');
  });

  it('recusa conta e senha demo em produção', () => {
    expect(() =>
      assertProductionSeedIsExplicit({
        NODE_ENV: 'production',
        ALLOW_PRODUCTION_SEED: 'true',
        SEED_ADMIN_EMAIL: 'admin@floraelis.com.br',
        SEED_ADMIN_PASSWORD: 'uma-senha-forte-com-mais-de-16',
      }),
    ).toThrow('diferente da conta demo');

    expect(() =>
      assertProductionSeedIsExplicit({
        NODE_ENV: 'production',
        ALLOW_PRODUCTION_SEED: 'true',
        SEED_ADMIN_EMAIL: 'owner@loja.example',
        SEED_ADMIN_PASSWORD: 'flora2026',
      }),
    ).toThrow('ao menos 16 caracteres');
  });

  it('permite produção explicitamente habilitada com credenciais fortes', () => {
    expect(() =>
      assertProductionSeedIsExplicit({
        NODE_ENV: 'production',
        ALLOW_PRODUCTION_SEED: 'true',
        SEED_ADMIN_EMAIL: 'owner@loja.example',
        SEED_ADMIN_PASSWORD: 'x9-Kp2-vL8-qR4-mN7',
      }),
    ).not.toThrow();
  });
});
