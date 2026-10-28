import { randomUUID } from 'node:crypto';
import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

/**
 * Barramento de invalidação de cache entre réplicas, via Redis pub/sub.
 *
 * Serve caches que vivem em MEMÓRIA em cada réplica (leitura local rápida, sem
 * round-trip): quando uma réplica muda o dado e limpa o seu cache, publica aqui
 * e as demais limpam o delas. A mensagem carrega só um sinal — nunca o dado —,
 * então não há serialização/segurança a considerar.
 *
 * Sem `REDIS_URL` tudo vira no-op: em instância única (dev/testes) o cache local
 * já é coerente e nenhuma conexão Redis é aberta.
 */
@Injectable()
export class CacheInvalidationBus implements OnModuleDestroy {
  private readonly logger = new Logger(CacheInvalidationBus.name);
  /** Identidade desta réplica — descarta o eco da própria publicação. */
  private readonly senderId = randomUUID();
  private readonly publisher?: Redis;
  private readonly subscriber?: Redis;
  private readonly handlers = new Map<string, () => void>();

  constructor(config: ConfigService) {
    const url = config.get<string>('redisUrl');
    if (!url) return;

    // ioredis reconecta e reassina os canais sozinho após queda; um erro de
    // Redis nunca deve derrubar a API — no pior caso caímos no TTL do cache.
    const opts = { maxRetriesPerRequest: 2, enableOfflineQueue: false };
    this.publisher = new Redis(url, opts);
    this.subscriber = new Redis(url, opts);
    this.publisher.on('error', (err) =>
      this.logger.warn(`Redis (pub): ${err.message}`),
    );
    this.subscriber.on('error', (err) =>
      this.logger.warn(`Redis (sub): ${err.message}`),
    );
    // Assina com a conexão pronta (e de novo a cada reconexão): antes disso,
    // com a fila offline desligada, o `subscribe` só falha.
    const subscriber = this.subscriber;
    subscriber.on('ready', () => {
      for (const channel of this.handlers.keys()) void this.subscribeNow(channel);
    });
    this.subscriber.on('message', (channel: string, message: string) => {
      if (message === this.senderId) return; // eco da própria réplica
      this.handlers.get(channel)?.();
    });
    this.logger.log('Invalidação de cache entre réplicas habilitada (Redis).');
  }

  get isEnabled(): boolean {
    return this.publisher !== undefined;
  }

  /**
   * Registra o que fazer quando OUTRA réplica invalidar `channel` (tipicamente
   * limpar um cache local). Idempotente por canal — o último handler vence.
   */
  async subscribe(channel: string, onInvalidate: () => void): Promise<void> {
    this.handlers.set(channel, onInvalidate);
    // Fora do `ready`, o evento acima assina quando a conexão abrir.
    if (this.subscriber?.status === 'ready') await this.subscribeNow(channel);
  }

  private async subscribeNow(channel: string): Promise<void> {
    try {
      await this.subscriber?.subscribe(channel);
    } catch (err) {
      this.logger.warn(
        `Falha ao assinar "${channel}": ${errMessage(err)} (só o TTL invalida).`,
      );
    }
  }

  /** Sinaliza às demais réplicas que devem invalidar `channel`. Fire-and-forget. */
  publish(channel: string): void {
    if (!this.publisher) return;
    this.publisher.publish(channel, this.senderId).catch((err) => {
      this.logger.warn(
        `Falha ao publicar invalidação em "${channel}": ${errMessage(err)}.`,
      );
    });
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.allSettled([this.publisher?.quit(), this.subscriber?.quit()]);
  }
}

function errMessage(err: unknown): string {
  return err instanceof Error ? err.message : 'erro desconhecido';
}
