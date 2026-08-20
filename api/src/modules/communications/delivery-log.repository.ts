import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  AttemptOutcome,
  DeliveryAttempt,
  DeliveryAttemptDocument,
  DeliveryTarget,
} from './schemas/delivery-attempt.schema';

@Injectable()
export class DeliveryLogRepository {
  constructor(
    @InjectModel(DeliveryAttempt.name)
    private readonly model: Model<DeliveryAttemptDocument>,
  ) {}

  /**
   * Registra a tentativa. O log **nunca** derruba a entrega: se a escrita
   * falhar (ou repetir a mesma tentativa), o erro é engolido — perder uma
   * linha de diagnóstico é menos grave do que perder a mensagem.
   */
  async record(input: {
    targetType: DeliveryTarget;
    targetId: Types.ObjectId | string;
    attempt: number;
    outcome: AttemptOutcome;
    statusCode?: number | null;
    detail?: string;
    durationMs: number;
  }): Promise<void> {
    try {
      await this.model.create([
        {
          ...input,
          statusCode: input.statusCode ?? null,
          detail: (input.detail ?? '').slice(0, 300),
        },
      ]);
    } catch {
      // Tentativa já registrada (unicidade) ou banco indisponível.
    }
  }

  attemptsOf(targetType: DeliveryTarget, targetId: string, limit = 50) {
    return this.model
      .find({ targetType, targetId })
      .sort({ attempt: 1 })
      .limit(limit)
      .exec();
  }
}
