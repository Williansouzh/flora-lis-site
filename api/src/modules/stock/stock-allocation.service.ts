import { Injectable, Logger } from '@nestjs/common';
import { ClientSession, Types } from 'mongoose';
import { OperationalMetricsService } from '../observability/operational-metrics.service';
import { OutboxRepository } from '../outbox/outbox.repository';
import {
  LotAllocationDocument,
  LotAllocationPurpose,
} from './schemas/lot-allocation.schema';
import { StockLotDocument } from './schemas/stock-lot.schema';
import { LotAllocationsRepository } from './lot-allocations.repository';
import { StockLotRepository } from './stock-lot.repository';
import { StockTarget } from './stock-balance.service';
import { planFefo, type AllocatableLot } from './stock-fefo.planner';

/** Replanejamentos antes de desistir: outra saída pode ter chegado antes. */
const PLAN_ATTEMPTS = 3;

export interface AllocationRequest {
  target: StockTarget;
  quantity: number;
  purpose: LotAllocationPurpose;
  ownerId: string;
  movementId: string | null;
  /** Prefixo da chave: cada lote alocado vira `{prefixo}:{índice}`. */
  idempotencyKey: string;
}

export type AllocationResult =
  | { kind: 'allocated'; allocations: LotAllocationDocument[] }
  | { kind: 'replayed'; allocations: LotAllocationDocument[] }
  | { kind: 'insufficient'; shortfall: number };

/**
 * Alocação FEFO atômica (D-011).
 *
 * O consumo de lote deixou de ser best-effort: ou a saída inteira encontra
 * cobertura nos lotes e é gravada com compare-and-swap lote a lote, ou nada é
 * consumido e quem chamou recebe o que faltou. Consumir metade em silêncio
 * produz um estoque que ninguém consegue explicar no dia seguinte.
 */
@Injectable()
export class StockAllocationService {
  private readonly logger = new Logger(StockAllocationService.name);

  constructor(
    private readonly lots: StockLotRepository,
    private readonly allocations: LotAllocationsRepository,
    private readonly outbox: OutboxRepository,
    private readonly metrics: OperationalMetricsService,
  ) {}

  async allocate(
    request: AllocationRequest,
    session?: ClientSession,
  ): Promise<AllocationResult> {
    const replay = await this.allocations.findByKeyPrefix(
      `${request.idempotencyKey}:`,
      session,
    );
    if (replay.length > 0) return { kind: 'replayed', allocations: replay };

    for (let attempt = 0; attempt < PLAN_ATTEMPTS; attempt += 1) {
      const available = await this.lots.findAllocatable(
        request.target.inventoryItemId,
        request.target.locationId,
        session,
      );
      const plan = planFefo(available.map(toAllocatable), request.quantity);
      if (plan.shortfall > 0) {
        await this.publishFailed(request, plan.shortfall, session);
        return { kind: 'insufficient', shortfall: plan.shortfall };
      }

      const consumed: { lotId: Types.ObjectId; quantity: number }[] = [];
      let lost = false;
      for (const allocation of plan.allocations) {
        const lotId = new Types.ObjectId(allocation.lotId);
        const updated = await this.lots.consumeAtomically(
          lotId,
          allocation.quantity,
          allocation.version,
          session,
        );
        if (!updated) {
          lost = true;
          break;
        }
        consumed.push({ lotId, quantity: allocation.quantity });
      }

      if (lost) {
        // Nada de alocação parcial: devolve o que já saiu e replaneja.
        for (const entry of consumed) {
          await this.lots.restore(entry.lotId, entry.quantity, session);
        }
        continue;
      }

      const records = await this.allocations.createMany(
        plan.allocations.map((allocation, index) => ({
          lotId: new Types.ObjectId(allocation.lotId),
          inventoryItemId: request.target.inventoryItemId,
          locationId: request.target.locationId,
          movementId: request.movementId
            ? new Types.ObjectId(request.movementId)
            : null,
          purpose: request.purpose,
          ownerId: request.ownerId,
          quantity: allocation.quantity,
          unitCost: allocation.unitCost,
          expiresAt: allocation.expiresAt,
          idempotencyKey: `${request.idempotencyKey}:${index}`,
        })),
        session,
      );

      await this.publishAllocated(request, plan.allocations.length, session);
      return { kind: 'allocated', allocations: records };
    }

    // Perdeu o CAS três vezes: o estoque está sendo disputado agora.
    await this.publishFailed(request, request.quantity, session);
    return { kind: 'insufficient', shortfall: request.quantity };
  }

  listByOwner(ownerId: string): Promise<LotAllocationDocument[]> {
    return this.allocations.listByOwner(ownerId);
  }

  private async publishAllocated(
    request: AllocationRequest,
    lots: number,
    session?: ClientSession,
  ): Promise<void> {
    await this.outbox.enqueue(
      {
        type: 'inventory.lot.consumed',
        aggregateId: String(request.target.inventoryItemId),
        deduplicationKey: `inventory.lot.consumed:${request.idempotencyKey}`,
        payload: {
          inventoryItemId: String(request.target.inventoryItemId),
          locationId: String(request.target.locationId),
          purpose: request.purpose,
          ownerId: request.ownerId,
          quantity: request.quantity,
          lots,
        },
      },
      session,
    );
  }

  private async publishFailed(
    request: AllocationRequest,
    shortfall: number,
    session?: ClientSession,
  ): Promise<void> {
    this.metrics.stockAllocationFailed();
    this.logger.error(
      `Alocação FEFO de ${request.quantity} para ${request.purpose} ${request.ownerId}: faltaram ${shortfall}.`,
    );
    await this.outbox.enqueue(
      {
        type: 'inventory.allocation.failed',
        aggregateId: String(request.target.inventoryItemId),
        deduplicationKey: `inventory.allocation.failed:${request.idempotencyKey}`,
        payload: {
          inventoryItemId: String(request.target.inventoryItemId),
          locationId: String(request.target.locationId),
          purpose: request.purpose,
          ownerId: request.ownerId,
          requested: request.quantity,
          shortfall,
        },
      },
      session,
    );
  }
}

function toAllocatable(lot: StockLotDocument): AllocatableLot {
  return {
    id: String(lot._id),
    quantity: lot.quantity,
    version: lot.version,
    expiresAt: lot.expiresAt,
    createdAt: lot.createdAt,
    unitCost: lot.cost,
  };
}
