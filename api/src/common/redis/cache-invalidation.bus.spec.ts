import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { CacheInvalidationBus } from './cache-invalidation.bus';

jest.mock('ioredis', () => ({ __esModule: true, default: jest.fn() }));

function redisClient() {
  return {
    status: 'ready',
    on: jest.fn(),
    subscribe: jest.fn().mockResolvedValue(1),
    publish: jest.fn().mockResolvedValue(1),
    quit: jest.fn().mockResolvedValue('OK'),
  };
}

function busWithRedis() {
  const publisher = redisClient();
  const subscriber = redisClient();
  jest
    .mocked(Redis)
    .mockImplementationOnce(() => publisher as never)
    .mockImplementationOnce(() => subscriber as never);
  const config = {
    get: (key: string) =>
      key === 'redisUrl' ? 'redis://cache.internal:6379' : undefined,
  } as ConfigService;
  return {
    bus: new CacheInvalidationBus(config),
    publisher,
    subscriber,
  };
}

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

describe('CacheInvalidationBus (com Redis)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('abre conexões separadas com fila offline desabilitada', () => {
    const { bus } = busWithRedis();

    expect(bus.isEnabled).toBe(true);
    expect(Redis).toHaveBeenCalledTimes(2);
    expect(Redis).toHaveBeenNthCalledWith(1, 'redis://cache.internal:6379', {
      maxRetriesPerRequest: 2,
      enableOfflineQueue: false,
    });
    expect(Logger.prototype.log).toHaveBeenCalledWith(
      'Invalidação de cache entre réplicas habilitada (Redis).',
    );
  });

  it('registra erros das duas conexões sem lançar', () => {
    const { publisher, subscriber } = busWithRedis();
    const publisherError = publisher.on.mock.calls.find(
      ([event]) => event === 'error',
    )?.[1] as (error: Error) => void;
    const subscriberError = subscriber.on.mock.calls.find(
      ([event]) => event === 'error',
    )?.[1] as (error: Error) => void;

    publisherError(new Error('publisher offline'));
    subscriberError(new Error('subscriber offline'));

    expect(Logger.prototype.warn).toHaveBeenCalledWith(
      'Redis (pub): publisher offline',
    );
    expect(Logger.prototype.warn).toHaveBeenCalledWith(
      'Redis (sub): subscriber offline',
    );
  });

  it('invalida somente mensagens de outra réplica no canal assinado', async () => {
    const { bus, publisher, subscriber } = busWithRedis();
    const handler = jest.fn();
    await bus.subscribe('tenant:tenant-a:settings', handler);
    const message = subscriber.on.mock.calls.find(
      ([event]) => event === 'message',
    )?.[1] as (channel: string, sender: string) => void;

    bus.publish('tenant:tenant-a:settings');
    const senderId = publisher.publish.mock.calls[0][1] as string;
    message('tenant:tenant-a:settings', senderId);
    message('tenant:tenant-b:settings', 'other-replica');
    message('tenant:tenant-a:settings', 'other-replica');

    expect(handler).toHaveBeenCalledTimes(1);
    expect(senderId).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('substitui o handler do mesmo canal de forma idempotente', async () => {
    const { bus, subscriber } = busWithRedis();
    const oldHandler = jest.fn();
    const currentHandler = jest.fn();
    await bus.subscribe('tenant:cache', oldHandler);
    await bus.subscribe('tenant:cache', currentHandler);
    const message = subscriber.on.mock.calls.find(
      ([event]) => event === 'message',
    )?.[1] as (channel: string, sender: string) => void;

    message('tenant:cache', 'other-replica');

    expect(oldHandler).not.toHaveBeenCalled();
    expect(currentHandler).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['erro conhecido', new Error('subscription offline'), 'subscription offline'],
    ['erro opaco', { token: 'secret' }, 'erro desconhecido'],
  ])('degrada para TTL quando subscribe falha com %s', async (_label, failure, message) => {
    const { bus, subscriber } = busWithRedis();
    subscriber.subscribe.mockRejectedValue(failure);

    await expect(bus.subscribe('tenant:cache', jest.fn())).resolves.toBeUndefined();

    expect(Logger.prototype.warn).toHaveBeenCalledWith(
      `Falha ao assinar "tenant:cache": ${message} (só o TTL invalida).`,
    );
  });

  it('antes da conexão abrir não assina; assina tudo quando fica pronta', async () => {
    // Com a fila offline desligada, assinar antes do `ready` rejeitava na hora
    // e a rejeição solta derrubava a API no boot.
    const { bus, subscriber } = busWithRedis();
    subscriber.status = 'connecting';

    await bus.subscribe('tenant:cache', jest.fn());
    expect(subscriber.subscribe).not.toHaveBeenCalled();

    const ready = subscriber.on.mock.calls.find(([event]) => event === 'ready')?.[1] as () => void;
    subscriber.status = 'ready';
    ready();
    await Promise.resolve();
    expect(subscriber.subscribe).toHaveBeenCalledWith('tenant:cache');
  });

  it.each([
    ['erro conhecido', new Error('publish offline'), 'publish offline'],
    ['erro opaco', { token: 'secret' }, 'erro desconhecido'],
  ])('mantém publish fire-and-forget quando falha com %s', async (_label, failure, message) => {
    const { bus, publisher } = busWithRedis();
    publisher.publish.mockRejectedValue(failure);

    expect(() => bus.publish('tenant:cache')).not.toThrow();
    await Promise.resolve();

    expect(Logger.prototype.warn).toHaveBeenCalledWith(
      `Falha ao publicar invalidação em "tenant:cache": ${message}.`,
    );
  });

  it('encerra as duas conexões mesmo se uma delas falhar', async () => {
    const { bus, publisher, subscriber } = busWithRedis();
    publisher.quit.mockRejectedValue(new Error('already offline'));

    await expect(bus.onModuleDestroy()).resolves.toBeUndefined();

    expect(publisher.quit).toHaveBeenCalledTimes(1);
    expect(subscriber.quit).toHaveBeenCalledTimes(1);
  });
});
