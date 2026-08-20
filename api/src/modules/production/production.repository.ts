import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model, Types } from 'mongoose';
import { CONFIGURATION_LIST_LIMIT } from 'src/common/collection-limits';
import {
  AssemblyJob,
  AssemblyJobDocument,
  AssemblyState,
} from './schemas/assembly-job.schema';
import {
  MaterialAllocation,
  MaterialAllocationDocument,
} from './schemas/material-allocation.schema';
import {
  MaterialConsumption,
  MaterialConsumptionDocument,
} from './schemas/material-consumption.schema';
import {
  WasteRecord,
  WasteRecordDocument,
} from './schemas/waste-record.schema';

@Injectable()
export class ProductionRepository {
  constructor(
    @InjectModel(AssemblyJob.name)
    private readonly jobs: Model<AssemblyJobDocument>,
    @InjectModel(MaterialAllocation.name)
    private readonly allocations: Model<MaterialAllocationDocument>,
    @InjectModel(MaterialConsumption.name)
    private readonly consumptions: Model<MaterialConsumptionDocument>,
    @InjectModel(WasteRecord.name)
    private readonly wastes: Model<WasteRecordDocument>,
  ) {}

  /** Um job por item do pedido; replay do checkout devolve o existente. */
  async ensure(
    data: Partial<AssemblyJob>,
    session?: ClientSession,
  ): Promise<{ job: AssemblyJobDocument; created: boolean }> {
    const existing = await this.findByOrderItem(
      data.orderId as Types.ObjectId,
      data.orderItemIndex as number,
      session,
    );
    if (existing) return { job: existing, created: false };

    try {
      const [job] = await this.jobs.create([data], { session });
      return { job, created: true };
    } catch (err) {
      if ((err as { code?: number }).code !== 11000) throw err;
      const raced = await this.findByOrderItem(
        data.orderId as Types.ObjectId,
        data.orderItemIndex as number,
        session,
      );
      if (!raced) throw err;
      return { job: raced, created: false };
    }
  }

  findById(id: string): Promise<AssemblyJobDocument | null> {
    if (!Types.ObjectId.isValid(id)) return Promise.resolve(null);
    return this.jobs.findById(id).exec();
  }

  findByOrderItem(
    orderId: Types.ObjectId,
    orderItemIndex: number,
    session?: ClientSession,
  ): Promise<AssemblyJobDocument | null> {
    return this.jobs
      .findOne({ orderId, orderItemIndex })
      .session(session ?? null)
      .exec();
  }

  findByOrder(orderId: Types.ObjectId): Promise<AssemblyJobDocument[]> {
    return this.jobs.find({ orderId }).sort({ orderItemIndex: 1 }).exec();
  }

  /** Fila da bancada: data prometida primeiro, depois ordem de chegada. */
  list(filter: {
    state?: AssemblyState;
    dueDate?: string;
  }): Promise<AssemblyJobDocument[]> {
    const query: Record<string, unknown> = {};
    if (filter.state) query.state = filter.state;
    if (filter.dueDate) query.dueDate = filter.dueDate;
    return this.jobs
      .find(query)
      .sort({ dueDate: 1, createdAt: 1 })
      .limit(CONFIGURATION_LIST_LIMIT)
      .exec();
  }

  transition(
    id: Types.ObjectId,
    from: AssemblyState[],
    to: AssemblyState,
    expectedVersion: number,
    patch: Record<string, unknown>,
    session?: ClientSession,
  ): Promise<AssemblyJobDocument | null> {
    return this.jobs
      .findOneAndUpdate(
        { _id: id, state: { $in: from }, version: expectedVersion },
        { $set: { state: to, ...patch }, $inc: { version: 1 } },
        { new: true, session },
      )
      .exec();
  }

  async createAllocation(
    data: Partial<MaterialAllocation>,
  ): Promise<{ allocation: MaterialAllocationDocument; created: boolean }> {
    const key = data.idempotencyKey as string;
    const existing = await this.allocations.findOne({ idempotencyKey: key }).exec();
    if (existing) return { allocation: existing, created: false };

    try {
      const [allocation] = await this.allocations.create([data]);
      return { allocation, created: true };
    } catch (err) {
      if ((err as { code?: number }).code !== 11000) throw err;
      const raced = await this.allocations
        .findOne({ idempotencyKey: key })
        .exec();
      if (!raced) throw err;
      return { allocation: raced, created: false };
    }
  }

  listAllocations(jobId: string): Promise<MaterialAllocationDocument[]> {
    if (!Types.ObjectId.isValid(jobId)) return Promise.resolve([]);
    return this.allocations
      .find({ jobId: new Types.ObjectId(jobId) })
      .sort({ createdAt: 1 })
      .exec();
  }

  findHeldAllocations(
    jobId: Types.ObjectId,
  ): Promise<MaterialAllocationDocument[]> {
    return this.allocations.find({ jobId, state: 'held' }).exec();
  }

  markAllocationConsumed(
    id: Types.ObjectId,
  ): Promise<MaterialAllocationDocument | null> {
    return this.allocations
      .findOneAndUpdate(
        { _id: id, state: 'held' },
        { $set: { state: 'consumed' } },
        { new: true },
      )
      .exec();
  }

  /** Fato append-only: replay devolve o registro anterior, não cria outro. */
  async recordConsumption(
    data: Partial<MaterialConsumption>,
  ): Promise<{ consumption: MaterialConsumptionDocument; created: boolean }> {
    const key = data.idempotencyKey as string;
    const existing = await this.consumptions
      .findOne({ idempotencyKey: key })
      .exec();
    if (existing) return { consumption: existing, created: false };
    try {
      const [consumption] = await this.consumptions.create([data]);
      return { consumption, created: true };
    } catch (err) {
      if ((err as { code?: number }).code !== 11000) throw err;
      const raced = await this.consumptions
        .findOne({ idempotencyKey: key })
        .exec();
      if (!raced) throw err;
      return { consumption: raced, created: false };
    }
  }

  listConsumptions(jobId: string): Promise<MaterialConsumptionDocument[]> {
    if (!Types.ObjectId.isValid(jobId)) return Promise.resolve([]);
    return this.consumptions
      .find({ jobId: new Types.ObjectId(jobId) })
      .sort({ createdAt: 1 })
      .exec();
  }

  async recordWaste(
    data: Partial<WasteRecord>,
  ): Promise<{ waste: WasteRecordDocument; created: boolean }> {
    const key = data.idempotencyKey as string;
    const existing = await this.wastes.findOne({ idempotencyKey: key }).exec();
    if (existing) return { waste: existing, created: false };
    try {
      const [waste] = await this.wastes.create([data]);
      return { waste, created: true };
    } catch (err) {
      if ((err as { code?: number }).code !== 11000) throw err;
      const raced = await this.wastes.findOne({ idempotencyKey: key }).exec();
      if (!raced) throw err;
      return { waste: raced, created: false };
    }
  }

  listWaste(jobId: string): Promise<WasteRecordDocument[]> {
    if (!Types.ObjectId.isValid(jobId)) return Promise.resolve([]);
    return this.wastes
      .find({ jobId: new Types.ObjectId(jobId) })
      .sort({ createdAt: 1 })
      .exec();
  }

  releaseAllocations(jobId: Types.ObjectId): Promise<unknown> {
    return this.allocations
      .updateMany(
        { jobId, state: 'held' },
        { $set: { state: 'released' } },
      )
      .exec();
  }
}
