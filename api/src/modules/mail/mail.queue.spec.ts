import { ConfigService } from '@nestjs/config';
import { ENQUEUE_TIMEOUT_MS, MailQueue, QUEUE_NAME } from './mail.queue';

/**
 * Contrato de degradação: sem REDIS_URL (ou sem SMTP) a fila fica desabilitada
 * e NÃO abre conexão — dev, testes e instância única caem no envio inline.
 */
describe('MailQueue (desabilitada)', () => {
  function queueWith(config: Record<string, string | undefined>): MailQueue {
    const svc = { get: (k: string) => config[k] } as unknown as ConfigService;
    return new MailQueue(svc);
  }

  it('fica desabilitada sem REDIS_URL, mesmo com SMTP', () => {
    expect(queueWith({ smtpHost: 'smtp.exemplo.com' }).isEnabled).toBe(false);
  });

  it('fica desabilitada sem SMTP, mesmo com Redis', () => {
    expect(queueWith({ redisUrl: 'redis://localhost:6379' }).isEnabled).toBe(
      false,
    );
  });

  it('add lança quando desabilitada (o chamador cai no inline)', async () => {
    const q = queueWith({});
    await expect(
      q.add({ from: 'f', to: 't', subject: 's', html: 'h' }),
    ).rejects.toThrow();
  });

  it('process é no-op e onModuleDestroy resolve sem conexões', async () => {
    const q = queueWith({});
    expect(() => q.process(async () => {})).not.toThrow();
    await expect(q.onModuleDestroy()).resolves.toBeUndefined();
  });
});

describe('MailQueue (Redis fora do ar)', () => {
  afterEach(() => jest.useRealTimers());

  it('desiste de enfileirar no teto em vez de travar o envio', async () => {
    jest.useFakeTimers();
    // Sem conexão real: o que interessa é o add que nunca resolve, como o
    // ioredis faz enquanto o Redis não volta.
    const q = new MailQueue({ get: () => undefined } as unknown as ConfigService);
    Object.assign(q, { queue: { add: () => new Promise<never>(() => {}) } });

    const pending = q.add({ from: 'f', to: 't', subject: 's', html: 'h' });
    jest.advanceTimersByTime(ENQUEUE_TIMEOUT_MS);
    await expect(pending).rejects.toThrow(/a tempo/);
  });

  it('o nome da fila é aceito pelo BullMQ (com Redis ligado, a API sobe)', () => {
    // O BullMQ recusa `:` no construtor da Queue.
    expect(QUEUE_NAME).not.toContain(':');
  });
});
