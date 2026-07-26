import { ConfigService } from '@nestjs/config';
import { CacheInvalidationBus } from './cache-invalidation.bus';

/**
 * O contrato crítico é a degradação: sem REDIS_URL o barramento é no-op puro e
 * NÃO abre conexão Redis — é assim que dev, testes e instância única rodam.
 */
describe('CacheInvalidationBus (sem Redis)', () => {
  function busWithoutRedis(): CacheInvalidationBus {
    const config = { get: () => undefined } as unknown as ConfigService;
    return new CacheInvalidationBus(config);
  }

  it('fica desabilitado quando REDIS_URL não está definido', () => {
    expect(busWithoutRedis().isEnabled).toBe(false);
  });

  it('publish é no-op e não lança', () => {
    expect(() => busWithoutRedis().publish('qualquer:canal')).not.toThrow();
  });

  it('subscribe registra o handler sem lançar nem exigir conexão', async () => {
    const bus = busWithoutRedis();
    const handler = jest.fn();
    await expect(bus.subscribe('c', handler)).resolves.toBeUndefined();
    // Sem Redis, ninguém dispara o handler — nenhuma mensagem chega.
    expect(handler).not.toHaveBeenCalled();
  });

  it('onModuleDestroy resolve mesmo sem conexões abertas', async () => {
    await expect(busWithoutRedis().onModuleDestroy()).resolves.toBeUndefined();
  });
});
