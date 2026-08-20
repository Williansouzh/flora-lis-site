import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { OutboxRepository } from '../outbox/outbox.repository';
import {
  CheckoutAttempt,
  CheckoutAttemptDocument,
  CheckoutStep,
} from './schemas/checkout-attempt.schema';

/**
 * Trilha do workflow de checkout (D-008).
 *
 * O checkout já era transacional; o que faltava era **saber onde ele morre**.
 * Cada tentativa registra os passos concluídos e o passo que falhou, com
 * mensagem sanitizada — sem isso, "o cliente disse que não conseguiu comprar"
 * é uma investigação que começa do zero.
 *
 * Nada aqui pode derrubar a venda: falha ao registrar a trilha é engolida.
 */
@Injectable()
export class CheckoutWorkflowService {
  private readonly logger = new Logger(CheckoutWorkflowService.name);

  constructor(
    @InjectModel(CheckoutAttempt.name)
    private readonly attempts: Model<CheckoutAttemptDocument>,
    private readonly outbox: OutboxRepository,
  ) {}

  async start(input: {
    idempotencyKey: string;
    strict: boolean;
    itemCount: number;
  }): Promise<CheckoutAttemptDocument | null> {
    return this.safe(async () => {
      const [attempt] = await this.attempts.create([
        {
          idempotencyKey: input.idempotencyKey,
          strict: input.strict,
          itemCount: input.itemCount,
          state: 'started',
        },
      ]);
      await this.publish('checkout.started', attempt);
      return attempt;
    });
  }

  async step(
    attempt: CheckoutAttemptDocument | null,
    step: CheckoutStep,
  ): Promise<void> {
    if (!attempt) return;
    await this.safe(() =>
      this.attempts
        .updateOne(
          { _id: attempt._id },
          { $addToSet: { completedSteps: step } },
        )
        .exec(),
    );
  }

  async complete(
    attempt: CheckoutAttemptDocument | null,
    orderId: string,
  ): Promise<void> {
    if (!attempt) return;
    await this.safe(async () => {
      const completed = await this.attempts
        .findOneAndUpdate(
          { _id: attempt._id, state: 'started' },
          { $set: { state: 'completed', orderId } },
          { new: true },
        )
        .exec();
      if (completed) await this.publish('checkout.completed', completed);
      return completed;
    });
  }

  async fail(
    attempt: CheckoutAttemptDocument | null,
    step: CheckoutStep,
    error: unknown,
  ): Promise<void> {
    if (!attempt) return;
    await this.safe(async () => {
      const failed = await this.attempts
        .findOneAndUpdate(
          { _id: attempt._id, state: 'started' },
          {
            $set: {
              state: 'failed',
              failedStep: step,
              lastError: this.sanitize(error),
            },
          },
          { new: true },
        )
        .exec();
      if (failed) await this.publish('checkout.failed', failed);
      return failed;
    });
  }

  private async publish(
    type: 'checkout.started' | 'checkout.completed' | 'checkout.failed',
    attempt: CheckoutAttemptDocument,
  ): Promise<void> {
    await this.outbox.enqueue({
      type,
      aggregateId: String(attempt._id),
      deduplicationKey: `${type}:${String(attempt._id)}`,
      payload: {
        attemptId: String(attempt._id),
        strict: attempt.strict,
        itemCount: attempt.itemCount,
        completedSteps: attempt.completedSteps,
        failedStep: attempt.failedStep,
        orderId: attempt.orderId,
        reason: attempt.lastError,
      },
    });
  }

  /** A trilha é observabilidade: nunca derruba o checkout. */
  private async safe<T>(run: () => Promise<T>): Promise<T | null> {
    try {
      return await run();
    } catch (err) {
      this.logger.error(`Trilha de checkout: ${this.sanitize(err)}`);
      return null;
    }
  }

  private sanitize(error: unknown): string {
    const message =
      error instanceof Error ? error.message : 'Erro desconhecido.';
    return message
      .replace(/Bearer\s+\S+/gi, 'Bearer [redacted]')
      .replace(/\S+@\S+\.\S+/g, '[email]')
      .slice(0, 300);
  }
}
