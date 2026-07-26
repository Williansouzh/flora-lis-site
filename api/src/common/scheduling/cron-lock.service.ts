import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { CronLock, CronLockDocument } from './schemas/cron-lock.schema';

/**
 * Lock distribuído para crons com efeito colateral não-idempotente.
 *
 * Sem isto, ao escalar a API horizontalmente TODAS as réplicas disparariam o
 * mesmo `@Cron` no mesmo instante — e-mails de cobrança/estoque sairiam em
 * duplicado. Aqui, cada tick tenta tomar um lease no Mongo; só a réplica
 * vencedora executa. As demais pulam o tick silenciosamente.
 *
 * Crons já coordenados por lease atômico POR DOCUMENTO (outbox, webhooks de
 * pagamento) NÃO usam este lock de propósito: lá queremos várias réplicas
 * drenando em paralelo, e o lease por documento já impede processamento duplo.
 */
@Injectable()
export class CronLockService {
  private readonly logger = new Logger(CronLockService.name);
  /** Identidade única desta réplica — distingue quem detém cada lease. */
  private readonly instanceId = `${process.pid}-${randomUUID()}`;

  constructor(
    @InjectModel(CronLock.name)
    private readonly model: Model<CronLockDocument>,
  ) {}

  /**
   * Roda `task` apenas se esta réplica conseguir o lock `name`. Retorna `true`
   * se executou, `false` se outra réplica já detinha o lease (tick pulado).
   *
   * `ttlMs` é a rede de segurança contra réplica que morre no meio da execução:
   * escolha um valor CONFORTAVELMENTE maior que a duração máxima da task e menor
   * que o intervalo do cron, para que o próximo tick recupere sem sobreposição.
   */
  async run(
    name: string,
    ttlMs: number,
    task: () => Promise<void>,
  ): Promise<boolean> {
    let acquired: boolean;
    try {
      acquired = await this.tryAcquire(name, ttlMs);
    } catch (err) {
      // Falha ao coordenar não pode derrubar o agendador — pula o tick.
      this.logger.error(
        `Lock "${name}": falha ao adquirir; tick ignorado.`,
        err as Error,
      );
      return false;
    }
    if (!acquired) return false;

    try {
      await task();
      return true;
    } finally {
      await this.release(name);
    }
  }

  private async tryAcquire(name: string, ttlMs: number): Promise<boolean> {
    const now = new Date();
    const leaseUntil = new Date(now.getTime() + ttlMs);
    try {
      // Toma o lease se estiver livre (leaseUntil <= agora) ou inexistente.
      // Se outra réplica o detém, o filtro não casa, o upsert tenta inserir e o
      // índice único dispara E11000 — sinal de que o lock está tomado.
      await this.model.collection.findOneAndUpdate(
        { name, leaseUntil: { $lte: now } },
        { $set: { owner: this.instanceId, leaseUntil } },
        { upsert: true },
      );
      return true;
    } catch (err) {
      if (isDuplicateKey(err)) return false;
      throw err;
    }
  }

  /** Libera o lease imediatamente — mas só se ainda formos o dono. */
  private async release(name: string): Promise<void> {
    try {
      await this.model.collection.updateOne(
        { name, owner: this.instanceId },
        { $set: { leaseUntil: new Date(0) } },
      );
    } catch (err) {
      // O lease expira sozinho pelo TTL; falhar aqui não é fatal.
      this.logger.warn(
        `Lock "${name}": falha ao liberar (expira via TTL): ${
          err instanceof Error ? err.message : 'erro desconhecido'
        }`,
      );
    }
  }
}

function isDuplicateKey(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 11_000
  );
}
