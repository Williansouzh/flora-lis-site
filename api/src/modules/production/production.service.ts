import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ClientSession, Types } from 'mongoose';
import type { AuthenticatedUser } from 'src/common/roles';
import { OutboxRepository } from '../outbox/outbox.repository';
import { StateTransitionsRepository } from '../state-transitions/state-transitions.repository';
import { StockReservationService } from '../stock/stock-reservation.service';
import { StockService } from '../stock/stock.service';
import { ProductionRepository } from './production.repository';
import {
  ASSEMBLY_TRANSITIONS,
  AssemblyJobDocument,
  AssemblyState,
} from './schemas/assembly-job.schema';
import { MaterialAllocationDocument } from './schemas/material-allocation.schema';
import { MaterialConsumptionDocument } from './schemas/material-consumption.schema';
import {
  WasteReason,
  WasteRecordDocument,
} from './schemas/waste-record.schema';

const CAS_ATTEMPTS = 3;

export interface PlanJobInput {
  orderId: string;
  orderItemIndex: number;
  variantId: string | null;
  productName: string;
  quantity: number;
  dueDate: string | null;
  composition: {
    versionId: string;
    version: number;
    lines: {
      inventoryItemId: string;
      quantity: number;
      unit: string;
      expectedWastePercent: number;
      required: boolean;
      flexibleGroup: string | null;
    }[];
  };
}

/**
 * Fila de montagem (D-014).
 *
 * O job carrega a receita **congelada do pedido**: republicar a composição
 * amanhã não muda o que a florista começou a montar hoje. Separar material é
 * um passo próprio — e separar não é gastar: o consumo real e a perda entram
 * no incremento 020.
 */
@Injectable()
export class ProductionService {
  private readonly logger = new Logger(ProductionService.name);

  constructor(
    private readonly repo: ProductionRepository,
    private readonly reservations: StockReservationService,
    private readonly stock: StockService,
    private readonly transitions: StateTransitionsRepository,
    private readonly outbox: OutboxRepository,
  ) {}

  async planForOrderItem(
    input: PlanJobInput,
    session?: ClientSession,
  ): Promise<AssemblyJobDocument> {
    const { job, created } = await this.repo.ensure(
      {
        orderId: new Types.ObjectId(input.orderId),
        orderItemIndex: input.orderItemIndex,
        variantId: input.variantId,
        productName: input.productName,
        quantity: input.quantity,
        compositionVersionId: input.composition.versionId,
        compositionVersion: input.composition.version,
        lines: input.composition.lines.map((line) => ({
          inventoryItemId: line.inventoryItemId,
          quantityPerUnit: line.quantity,
          unit: line.unit,
          expectedWastePercent: line.expectedWastePercent,
          required: line.required,
          flexibleGroup: line.flexibleGroup,
        })),
        state: 'planned',
        dueDate: input.dueDate,
      },
      session,
    );
    if (created) await this.publish('assembly.planned', job, session);
    return job;
  }

  list(filter: { state?: AssemblyState; dueDate?: string }) {
    return this.repo.list(filter);
  }

  async report(id: string): Promise<{
    assemblyJob: AssemblyJobDocument;
    materialAllocations: MaterialAllocationDocument[];
    materialConsumptions: MaterialConsumptionDocument[];
    wasteRecords: WasteRecordDocument[];
  }> {
    const assemblyJob = await this.repo.findById(id);
    if (!assemblyJob) throw new NotFoundException('Job de montagem não encontrado.');
    return {
      assemblyJob,
      materialAllocations: await this.repo.listAllocations(id),
      materialConsumptions: await this.repo.listConsumptions(id),
      wasteRecords: await this.repo.listWaste(id),
    };
  }

  /**
   * Separa o material da receita. O que não couber no saldo projetado bloqueia
   * o job em vez de deixá-lo seguir: montar sem material é descobrir a falta
   * na bancada, com o cliente esperando.
   */
  async allocate(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<AssemblyJobDocument> {
    const job = await this.repo.findById(id);
    if (!job) throw new NotFoundException('Job de montagem não encontrado.');
    if (job.state !== 'planned' && job.state !== 'blocked') {
      throw new ConflictException(
        `Job em "${job.state}" não pode separar material de novo.`,
      );
    }

    const missing: string[] = [];
    for (const [index, line] of job.lines.entries()) {
      const quantity = line.quantityPerUnit *
        (1 + line.expectedWastePercent / 100) *
        job.quantity;
      const reservation = await this.reservations.reserveForAssembly({
        jobId: String(job._id),
        inventoryItemId: new Types.ObjectId(line.inventoryItemId),
        quantity,
        idempotencyKey: `assembly:${String(job._id)}:${index}`,
      });
      await this.repo.createAllocation({
        jobId: job._id as Types.ObjectId,
        inventoryItemId: new Types.ObjectId(line.inventoryItemId),
        quantity,
        state: reservation ? 'held' : 'released',
        reservationId: reservation
          ? (reservation._id as Types.ObjectId)
          : null,
        idempotencyKey: `assembly:${String(job._id)}:${index}`,
      });
      if (!reservation && line.required) missing.push(line.inventoryItemId);
    }

    if (missing.length > 0) {
      return this.transition(
        id,
        'blocked',
        actor,
        `sem material para ${missing.length} insumo(s) obrigatório(s)`,
      );
    }
    return this.transition(id, 'allocated', actor);
  }

  /**
   * Consome o material separado: baixa lote por FEFO, grava o movimento e
   * registra o fato de consumo com o custo real. Append-only por definição —
   * consumo não se edita.
   */
  async consume(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<{
    assemblyJob: AssemblyJobDocument;
    consumed: number;
    totalCost: number;
  }> {
    const job = await this.repo.findById(id);
    if (!job) throw new NotFoundException('Job de montagem não encontrado.');
    if (job.state !== 'assembling' && job.state !== 'ready') {
      throw new ConflictException(
        'Só é possível registrar consumo com a montagem em andamento.',
      );
    }

    const held = await this.repo.findHeldAllocations(job._id as Types.ObjectId);
    let consumed = 0;
    let totalCost = 0;

    for (const [index, allocation] of held.entries()) {
      const key = `assembly:${id}:consume:${index}`;
      const result = await this.stock.consumeMaterial({
        inventoryItemId: allocation.inventoryItemId,
        quantity: allocation.quantity,
        purpose: 'production',
        ownerId: id,
        note: `Montagem do pedido ${String(job.orderId)}`,
        by: actor.email,
        idempotencyKey: key,
        reservationId: allocation.reservationId,
      });

      const { consumption, created } = await this.repo.recordConsumption({
        jobId: job._id as Types.ObjectId,
        inventoryItemId: allocation.inventoryItemId,
        quantity: result.quantity,
        expectedQuantity: allocation.quantity,
        totalCost: result.totalCost,
        movementId: result.movement._id as Types.ObjectId,
        idempotencyKey: key,
      });
      await this.repo.markAllocationConsumed(
        allocation._id as Types.ObjectId,
      );
      if (!created) continue;

      consumed += consumption.quantity;
      totalCost += consumption.totalCost;
      await this.publishMaterial('material.consumed', job, {
        inventoryItemId: String(allocation.inventoryItemId),
        quantity: consumption.quantity,
        expectedQuantity: consumption.expectedQuantity,
        totalCost: consumption.totalCost,
      });
    }

    await this.publishYield(job);
    return { assemblyJob: job, consumed, totalCost };
  }

  /**
   * Registra perda com causa estruturada. A baixa é real: o material sai do
   * lote e do saldo, e o custo perdido fica visível.
   */
  async recordWaste(
    id: string,
    input: {
      inventoryItemId: string;
      quantity: number;
      reason: WasteReason;
      note?: string;
      idempotencyKey: string;
    },
    actor: AuthenticatedUser,
  ): Promise<WasteRecordDocument> {
    const job = await this.repo.findById(id);
    if (!job) throw new NotFoundException('Job de montagem não encontrado.');

    const key = `assembly:${id}:waste:${input.idempotencyKey}`;
    const result = await this.stock.consumeMaterial({
      inventoryItemId: new Types.ObjectId(input.inventoryItemId),
      quantity: input.quantity,
      purpose: 'loss',
      ownerId: id,
      note: `Perda na montagem (${input.reason})`,
      by: actor.email,
      idempotencyKey: key,
    });

    const { waste, created } = await this.repo.recordWaste({
      jobId: job._id as Types.ObjectId,
      inventoryItemId: new Types.ObjectId(input.inventoryItemId),
      quantity: result.quantity,
      reason: input.reason,
      totalCost: result.totalCost,
      movementId: result.movement._id as Types.ObjectId,
      actorId: actor.sub,
      note: (input.note ?? '').slice(0, 300),
      idempotencyKey: key,
    });
    if (created) {
      await this.publishMaterial('waste.recorded', job, {
        inventoryItemId: input.inventoryItemId,
        quantity: waste.quantity,
        reason: waste.reason,
        totalCost: waste.totalCost,
      });
    }
    return waste;
  }

  /**
   * Yield real do job: quanto a receita previa contra quanto saiu de fato.
   * É o número que diz se a receita está honesta com a bancada.
   */
  private async publishYield(job: AssemblyJobDocument): Promise<void> {
    const consumptions = await this.repo.listConsumptions(String(job._id));
    if (consumptions.length === 0) return;
    const expected = consumptions.reduce(
      (sum, entry) => sum + entry.expectedQuantity,
      0,
    );
    const actual = consumptions.reduce((sum, entry) => sum + entry.quantity, 0);
    const cost = consumptions.reduce((sum, entry) => sum + entry.totalCost, 0);

    await this.outbox.enqueue({
      type: 'assembly.yield-calculated',
      aggregateId: String(job._id),
      deduplicationKey: `assembly.yield-calculated:${String(job._id)}:${consumptions.length}`,
      payload: {
        jobId: String(job._id),
        orderId: String(job.orderId),
        expectedQuantity: expected,
        actualQuantity: actual,
        yieldRatio: expected > 0 ? Number((actual / expected).toFixed(4)) : null,
        totalCost: cost,
      },
    });
  }

  private async publishMaterial(
    type: 'material.consumed' | 'waste.recorded',
    job: AssemblyJobDocument,
    payload: Record<string, unknown>,
  ): Promise<void> {
    await this.outbox.enqueue({
      type,
      aggregateId: String(job._id),
      deduplicationKey: `${type}:${String(job._id)}:${JSON.stringify(payload.inventoryItemId)}:${String(payload.quantity)}`,
      payload: {
        jobId: String(job._id),
        orderId: String(job.orderId),
        ...payload,
      },
    });
  }

  /** Move o job com CAS por versão e trilha append-only (kernel 007). */
  async transition(
    id: string,
    targetState: AssemblyState,
    actor: AuthenticatedUser,
    reason = '',
  ): Promise<AssemblyJobDocument> {
    const current = await this.repo.findById(id);
    if (!current) throw new NotFoundException('Job de montagem não encontrado.');
    if (current.state === targetState) return current;

    const idempotencyKey = `assembly:${id}:${targetState}:${current.version}`;
    const recorded = await this.transitions.findByIdempotencyKey(
      'assembly-job',
      id,
      idempotencyKey,
    );
    if (recorded) return current;

    const patch: Record<string, unknown> = {};
    if (targetState === 'allocated') patch.allocatedAt = new Date();
    if (targetState === 'assembling') patch.startedAt = new Date();
    if (targetState === 'ready') patch.readyAt = new Date();
    patch.blockedReason = targetState === 'blocked' ? reason.slice(0, 300) : '';

    const moved = await this.applyTransition(current, targetState, patch);
    if (!moved) {
      throw new ConflictException(
        `Não é possível ir de "${current.state}" para "${targetState}".`,
      );
    }

    await this.transitions.create({
      aggregateType: 'assembly-job',
      aggregateId: id,
      fromState: current.state,
      toState: targetState,
      expectedState: current.state,
      idempotencyKey,
      commandVersion: 'state-transition/v1',
      actorType: 'user',
      actorId: actor.sub,
      actorRole: actor.role,
      reason,
      correlationId: idempotencyKey,
    });

    if (targetState === 'cancelled') {
      await this.releaseMaterial(moved);
    }
    await this.publish(this.eventOf(targetState), moved);
    return moved;
  }

  /** Job cancelado devolve o material separado para a próxima montagem. */
  private async releaseMaterial(job: AssemblyJobDocument): Promise<void> {
    try {
      await this.reservations.releaseForOwner('assembly', String(job._id));
      await this.repo.releaseAllocations(job._id as Types.ObjectId);
    } catch (err) {
      this.logger.error(
        `Job ${String(job._id)}: material não devolvido: ${
          err instanceof Error ? err.message : 'erro desconhecido'
        }`,
      );
    }
  }

  private async applyTransition(
    current: AssemblyJobDocument,
    targetState: AssemblyState,
    patch: Record<string, unknown>,
  ): Promise<AssemblyJobDocument | null> {
    const sources = ASSEMBLY_TRANSITIONS[targetState];
    let version = current.version;
    for (let attempt = 0; attempt < CAS_ATTEMPTS; attempt += 1) {
      const moved = await this.repo.transition(
        current._id as Types.ObjectId,
        sources,
        targetState,
        version,
        patch,
      );
      if (moved) return moved;
      const fresh = await this.repo.findById(String(current._id));
      if (!fresh || !sources.includes(fresh.state)) return null;
      version = fresh.version;
    }
    return null;
  }

  private eventOf(state: AssemblyState): string {
    if (state === 'allocated') return 'assembly.allocated';
    if (state === 'assembling') return 'assembly.started';
    if (state === 'ready') return 'assembly.ready';
    if (state === 'blocked') return 'assembly.blocked';
    return 'assembly.cancelled';
  }

  private async publish(
    type: string,
    job: AssemblyJobDocument,
    session?: ClientSession,
  ): Promise<void> {
    await this.outbox.enqueue(
      {
        type: type as 'assembly.planned',
        aggregateId: String(job._id),
        deduplicationKey: `${type}:${String(job._id)}:${job.version}`,
        payload: {
          jobId: String(job._id),
          orderId: String(job.orderId),
          orderItemIndex: job.orderItemIndex,
          state: job.state,
          version: job.version,
          quantity: job.quantity,
          dueDate: job.dueDate,
          compositionVersionId: job.compositionVersionId,
          lineCount: job.lines.length,
        },
      },
      session,
    );
  }
}
