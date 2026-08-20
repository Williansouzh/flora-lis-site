import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model, Types } from 'mongoose';
import { CONFIGURATION_LIST_LIMIT } from 'src/common/collection-limits';
import {
  DeliveryTask,
  DeliveryTaskDocument,
} from './schemas/delivery-task.schema';
import {
  Fulfillment,
  FulfillmentDocument,
  FulfillmentState,
} from './schemas/fulfillment.schema';

@Injectable()
export class FulfillmentRepository {
  constructor(
    @InjectModel(Fulfillment.name)
    private readonly model: Model<FulfillmentDocument>,
    @InjectModel(DeliveryTask.name)
    private readonly tasks: Model<DeliveryTaskDocument>,
  ) {}

  /** Um fulfillment por pedido; replay do checkout devolve o existente. */
  async ensure(
    data: Partial<Fulfillment>,
    session?: ClientSession,
  ): Promise<{ fulfillment: FulfillmentDocument; created: boolean }> {
    const existing = await this.findByOrder(
      data.orderId as Types.ObjectId,
      session,
    );
    if (existing) return { fulfillment: existing, created: false };

    try {
      const [fulfillment] = await this.model.create([data], { session });
      return { fulfillment, created: true };
    } catch (err) {
      if ((err as { code?: number }).code !== 11000) throw err;
      const raced = await this.findByOrder(
        data.orderId as Types.ObjectId,
        session,
      );
      if (!raced) throw err;
      return { fulfillment: raced, created: false };
    }
  }

  findById(id: string): Promise<FulfillmentDocument | null> {
    if (!Types.ObjectId.isValid(id)) return Promise.resolve(null);
    return this.model.findById(id).exec();
  }

  findByOrder(
    orderId: Types.ObjectId,
    session?: ClientSession,
  ): Promise<FulfillmentDocument | null> {
    return this.model
      .findOne({ orderId })
      .session(session ?? null)
      .exec();
  }

  list(state?: FulfillmentState): Promise<FulfillmentDocument[]> {
    return this.model
      .find(state ? { state } : {})
      .sort({ scheduledFor: 1, createdAt: -1 })
      .limit(CONFIGURATION_LIST_LIMIT)
      .exec();
  }

  /**
   * Compare-and-swap do estado de execução. O filtro exige a origem esperada
   * E a versão: duas telas abertas no mesmo pedido não conseguem despachar
   * duas vezes.
   */
  transition(
    id: Types.ObjectId,
    from: FulfillmentState[],
    to: FulfillmentState,
    expectedVersion: number,
    patch: Record<string, unknown>,
    session?: ClientSession,
  ): Promise<FulfillmentDocument | null> {
    return this.model
      .findOneAndUpdate(
        { _id: id, state: { $in: from }, version: expectedVersion },
        { $set: { state: to, ...patch }, $inc: { version: 1 } },
        { new: true, session },
      )
      .exec();
  }

  async createTask(
    data: Partial<DeliveryTask>,
    session?: ClientSession,
  ): Promise<DeliveryTaskDocument> {
    const [task] = await this.tasks.create([data], { session });
    return task;
  }

  findOpenTask(
    fulfillmentId: Types.ObjectId,
    session?: ClientSession,
  ): Promise<DeliveryTaskDocument | null> {
    return this.tasks
      .findOne({ fulfillmentId, state: 'open' })
      .session(session ?? null)
      .exec();
  }

  listTasks(fulfillmentId: string): Promise<DeliveryTaskDocument[]> {
    if (!Types.ObjectId.isValid(fulfillmentId)) return Promise.resolve([]);
    return this.tasks
      .find({ fulfillmentId: new Types.ObjectId(fulfillmentId) })
      .sort({ createdAt: 1 })
      .exec();
  }

  /** Fecha a tarefa aberta registrando o desfecho e a tentativa. */
  closeTask(
    id: Types.ObjectId,
    state: 'delivered' | 'failed' | 'cancelled',
    failureReason: string,
    session?: ClientSession,
  ): Promise<DeliveryTaskDocument | null> {
    return this.tasks
      .findOneAndUpdate(
        { _id: id, state: 'open' },
        {
          $set: { state, failureReason, lastAttemptAt: new Date() },
          $inc: { attempts: 1 },
        },
        { new: true, session },
      )
      .exec();
  }
}
