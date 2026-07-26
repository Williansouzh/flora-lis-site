import { ConfigService } from '@nestjs/config';
import { MailQueue } from './mail.queue';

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
