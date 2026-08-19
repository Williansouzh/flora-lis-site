import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model, Types } from 'mongoose';
import {
  LotAllocation,
  LotAllocationDocument,
  LotAllocationPurpose,
} from './schemas/lot-allocation.schema';

export interface LotAllocationInput {
  lotId: Types.ObjectId;
  inventoryItemId: Types.ObjectId;
  locationId: Types.ObjectId;
  movementId: Types.ObjectId | null;
  purpose: LotAllocationPurpose;
  ownerId: string;
  quantity: number;
  unitCost: number | null;
  expiresAt: Date | null;
  idempotencyKey: string;
}

@Injectable()
export class LotAllocationsRepository {
  constructor(
    @InjectModel(LotAllocation.name)
    private readonly model: Model<LotAllocationDocument>,
  ) {}

  async createMany(
    inputs: LotAllocationInput[],
    session?: ClientSession,
  ): Promise<LotAllocationDocument[]> {
    if (inputs.length === 0) return [];
    return this.model.insertMany(inputs, { session });
  }

  /** Replay do mesmo comando: as alocações já gravadas. */
  findByKeyPrefix(
    prefix: string,
    session?: ClientSession,
  ): Promise<LotAllocationDocument[]> {
    return this.model
      .find({ idempotencyKey: { $regex: `^${escapeRegex(prefix)}` } })
      .session(session ?? null)
      .exec();
  }

  listByOwner(ownerId: string): Promise<LotAllocationDocument[]> {
    return this.model.find({ ownerId }).sort({ createdAt: 1 }).exec();
  }
}

/** A chave vem de ids internos, mas escapar evita surpresa em regex. */
function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
