import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ClientSession, Types } from 'mongoose';
import { OutboxRepository } from '../outbox/outbox.repository';
import { StateTransitionsRepository } from '../state-transitions/state-transitions.repository';
import type { StateTransitionActorType } from '../state-transitions/schemas/state-transition.schema';
import { FulfillmentRepository } from './fulfillment.repository';
import { DeliveryTaskDocument } from './schemas/delivery-task.schema';
import {
  FULFILLMENT_TRANSITIONS,
  FulfillmentDocument,
  FulfillmentMethod,
  FulfillmentState,
} from './schemas/fulfillment.schema';

const CAS_ATTEMPTS = 3;

export interface CreateFulfillmentInput {
  orderId: string;
  method: FulfillmentMethod;
  lines: { productId: string; name: string; quantity: number }[];
  promise: {
    date: string | null;
    window: string | null;
    zoneName: string | null;
    fee: number;
  } | null;
}

export interface FulfillmentCommand {
  targetState: FulfillmentState;
  expectedState?: FulfillmentState;
  idempotencyKey: string;
  reason?: string;
  courier?: string;
  trackingCode?: string;
  actorType: StateTransitionActorType;
  actorId: string;
  actorRole: string;
}

/**
 * Ciclo de vida da execução (D-006).
 *
 * Só cuida do eixo de fulfillment: nada aqui sabe o que acontece com o pedido.
 * A projeção para o `Order` — que continua sendo a leitura oficial — é
 * responsabilidade de quem orquestra os dois, para que este serviço não vire
 * mais um lugar de onde o estado do pedido pode mudar.
 */
@Injectable()
export class FulfillmentService {
  constructor(
    private readonly repo: FulfillmentRepository,
    private readonly transitions: StateTransitionsRepository,
    private readonly outbox: OutboxRepository,
  ) {}

  async createForOrder(
    input: CreateFulfillmentInput,
    session?: ClientSession,
  ): Promise<FulfillmentDocument> {
    const { fulfillment, created } = await this.repo.ensure(
      {
        orderId: new Types.ObjectId(input.orderId),
        method: input.method,
        state: 'unassigned',
        lines: input.lines,
        promise: input.promise,
        scheduledFor: input.promise?.date
          ? new Date(`${input.promise.date}T00:00:00.000Z`)
          : null,
      },
      session,
    );
    if (created) {
      await this.publish('fulfillment.created', fulfillment, session);
    }
    return fulfillment;
  }

  findById(id: string): Promise<FulfillmentDocument | null> {
    return this.repo.findById(id);
  }

  findByOrder(orderId: string): Promise<FulfillmentDocument | null> {
    if (!Types.ObjectId.isValid(orderId)) return Promise.resolve(null);
    return this.repo.findByOrder(new Types.ObjectId(orderId));
  }

  list(state?: FulfillmentState): Promise<FulfillmentDocument[]> {
    return this.repo.list(state);
  }

  listTasks(fulfillmentId: string): Promise<DeliveryTaskDocument[]> {
    return this.repo.listTasks(fulfillmentId);
  }

  /**
   * Move a execução. Replay da mesma chave devolve o estado já alcançado sem
   * repetir efeito — a trilha de transições é a mesma do pedido (kernel 007).
   */
  async transition(
    id: string,
    command: FulfillmentCommand,
    session?: ClientSession,
  ): Promise<FulfillmentDocument> {
    const current = await this.repo.findById(id);
    if (!current) throw new NotFoundException('Execução não encontrada.');

    const recorded = await this.transitions.findByIdempotencyKey(
      'fulfillment',
      id,
      command.idempotencyKey,
      session,
    );
    if (recorded) return current;

    if (
      command.targetState === 'out_for_delivery' &&
      current.method !== 'entrega'
    ) {
      throw new ConflictException(
        'Retirada não sai para entrega: o cliente busca na loja.',
      );
    }

    const sources = command.expectedState
      ? [command.expectedState]
      : FULFILLMENT_TRANSITIONS[command.targetState];
    const moved = await this.applyTransition(current, sources, command, session);
    if (!moved) {
      throw new ConflictException(
        `Não é possível ir de "${current.state}" para "${command.targetState}".`,
      );
    }

    await this.transitions.create(
      {
        aggregateType: 'fulfillment',
        aggregateId: id,
        fromState: current.state,
        toState: command.targetState,
        expectedState: command.expectedState ?? null,
        idempotencyKey: command.idempotencyKey,
        commandVersion: 'state-transition/v1',
        actorType: command.actorType,
        actorId: command.actorId,
        actorRole: command.actorRole,
        reason: command.reason ?? '',
        correlationId: command.idempotencyKey,
      },
      session,
    );

    await this.syncTask(moved, command, session);
    await this.publish(this.eventOf(command.targetState), moved, session);
    return moved;
  }

  private async applyTransition(
    current: FulfillmentDocument,
    sources: FulfillmentState[],
    command: FulfillmentCommand,
    session?: ClientSession,
  ): Promise<FulfillmentDocument | null> {
    const patch: Record<string, unknown> = {};
    if (command.targetState === 'out_for_delivery') {
      patch.dispatchedAt = new Date();
    }
    if (command.targetState === 'delivered') patch.deliveredAt = new Date();
    if (command.targetState === 'failed') {
      patch.failureReason = (command.reason ?? '').slice(0, 300);
    }

    let version = current.version;
    for (let attempt = 0; attempt < CAS_ATTEMPTS; attempt += 1) {
      const moved = await this.repo.transition(
        current._id as Types.ObjectId,
        sources,
        command.targetState,
        version,
        patch,
        session,
      );
      if (moved) return moved;
      const fresh = await this.repo.findById(String(current._id));
      if (!fresh || !sources.includes(fresh.state)) return null;
      version = fresh.version;
    }
    return null;
  }

  /** A tarefa de última milha nasce no despacho e fecha no desfecho. */
  private async syncTask(
    fulfillment: FulfillmentDocument,
    command: FulfillmentCommand,
    session?: ClientSession,
  ): Promise<void> {
    const fulfillmentId = fulfillment._id as Types.ObjectId;
    if (command.targetState === 'out_for_delivery') {
      const open = await this.repo.findOpenTask(fulfillmentId, session);
      if (open) return;
      await this.repo.createTask(
        {
          fulfillmentId,
          orderId: fulfillment.orderId,
          state: 'open',
          courier: command.courier ?? '',
          trackingCode: command.trackingCode ?? '',
        },
        session,
      );
      return;
    }

    if (
      command.targetState !== 'delivered' &&
      command.targetState !== 'failed' &&
      command.targetState !== 'cancelled'
    ) {
      return;
    }
    const open = await this.repo.findOpenTask(fulfillmentId, session);
    if (!open) return;
    await this.repo.closeTask(
      open._id as Types.ObjectId,
      command.targetState,
      command.targetState === 'failed' ? (command.reason ?? '').slice(0, 300) : '',
      session,
    );
  }

  private eventOf(state: FulfillmentState): string {
    if (state === 'scheduled') return 'fulfillment.scheduled';
    if (state === 'out_for_delivery') return 'fulfillment.dispatched';
    if (state === 'delivered') return 'fulfillment.delivered';
    if (state === 'failed') return 'fulfillment.failed';
    return 'fulfillment.cancelled';
  }

  private async publish(
    type: string,
    fulfillment: FulfillmentDocument,
    session?: ClientSession,
  ): Promise<void> {
    await this.outbox.enqueue(
      {
        type: type as 'fulfillment.created',
        aggregateId: String(fulfillment._id),
        deduplicationKey: `${type}:${String(fulfillment._id)}:${fulfillment.version}`,
        payload: {
          fulfillmentId: String(fulfillment._id),
          orderId: String(fulfillment.orderId),
          method: fulfillment.method,
          state: fulfillment.state,
          version: fulfillment.version,
          scheduledFor: fulfillment.scheduledFor,
          // Quando a entrega saiu e quando concluiu: é o que permite medir
          // pontualidade sem consultar o pedido.
          dispatchedAt: fulfillment.dispatchedAt,
          deliveredAt: fulfillment.deliveredAt,
          lineCount: fulfillment.lines.length,
        },
      },
      session,
    );
  }
}
