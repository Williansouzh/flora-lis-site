import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  TenantStorage,
  TenantStorageDocument,
} from './schemas/tenant-storage.schema';

export type ReserveStatus = 'ok' | 'needs-init' | 'exceeded';

export interface ReserveResult {
  status: ReserveStatus;
  usedBytes: number;
}

/**
 * Contador atômico de uso de storage por loja. Tenant-escopado: todas as
 * operações agem sobre o documento único da loja no contexto atual.
 */
@Injectable()
export class StorageUsageService {
  constructor(
    @InjectModel(TenantStorage.name)
    private readonly model: Model<TenantStorageDocument>,
  ) {}

  /**
   * Reserva `bytes` contra a quota, atomicamente.
   *
   * - Sem o contador semeado e sem `seedUsedBytes`: retorna `needs-init` para o
   *   chamador (BFF) medir o uso real UMA vez e reenviar como semente.
   * - Semeado (ou com semente informada): incrementa só se couber na quota;
   *   caso contrário `exceeded`. A condição roda dentro do próprio update, então
   *   uploads concorrentes não furam o limite.
   */
  async reserve(
    bytes: number,
    quotaBytes: number,
    seedUsedBytes?: number,
  ): Promise<ReserveResult> {
    const existing = await this.model.findOne().select('usedBytes initialized').lean().exec();
    if (!existing?.initialized) {
      if (seedUsedBytes === undefined) {
        return { status: 'needs-init', usedBytes: existing?.usedBytes ?? 0 };
      }
      await this.initialize(Math.max(0, Math.floor(seedUsedBytes)));
    }

    const updated = await this.model
      .findOneAndUpdate(
        {
          initialized: true,
          $expr: { $lte: [{ $add: ['$usedBytes', bytes] }, quotaBytes] },
        },
        { $inc: { usedBytes: bytes } },
        { new: true },
      )
      .select('usedBytes')
      .exec();

    if (!updated) {
      const current = await this.model.findOne().select('usedBytes').lean().exec();
      return { status: 'exceeded', usedBytes: current?.usedBytes ?? 0 };
    }
    return { status: 'ok', usedBytes: updated.usedBytes };
  }

  /**
   * Devolve `bytes` ao contador (rollback quando a escrita no storage falha
   * DEPOIS da reserva). Nunca desce abaixo de zero.
   */
  async release(bytes: number): Promise<{ usedBytes: number }> {
    const updated = await this.model
      .findOneAndUpdate({ initialized: true }, [
        {
          $set: {
            usedBytes: {
              $max: [0, { $subtract: ['$usedBytes', bytes] }],
            },
          },
        },
      ], { new: true })
      .select('usedBytes')
      .exec();
    return { usedBytes: updated?.usedBytes ?? 0 };
  }

  /** Semeia o contador com o uso real medido, uma única vez. */
  private async initialize(usedBytes: number): Promise<void> {
    try {
      await this.model.updateOne(
        { initialized: { $ne: true } },
        { $set: { usedBytes, initialized: true } },
        { upsert: true },
      );
    } catch (err) {
      // Outra reserva concorrente semeou primeiro — o índice único disparou.
      if (!isDuplicateKey(err)) throw err;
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
