import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, FilterQuery, Model, Types } from 'mongoose';
import { ApiEntity, toApiEntity } from 'src/common/schema.helpers';
import {
  InventoryItem,
  InventoryItemDocument,
  InventoryItemType,
  InventoryUnit,
} from './schemas/inventory-item.schema';

export interface InventoryItemFilter {
  search?: string;
  type?: InventoryItemType;
  unit?: InventoryUnit;
  onlyActive?: boolean;
}

@Injectable()
export class InventoryItemsRepository {
  constructor(
    @InjectModel(InventoryItem.name)
    private readonly model: Model<InventoryItemDocument>,
  ) {}

  async findAllPaginated(
    filter: InventoryItemFilter,
    page: number,
    limit: number,
  ): Promise<{ items: ApiEntity<InventoryItem>[]; total: number }> {
    const query = this.buildQuery(filter);
    const [documents, total] = await Promise.all([
      this.model
        .find(query)
        .sort({ name: 1, _id: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      this.model.countDocuments(query),
    ]);
    return { items: documents.map(toApiEntity), total };
  }

  findById(
    id: string,
    session?: ClientSession,
  ): Promise<InventoryItemDocument | null> {
    if (!Types.ObjectId.isValid(id)) return Promise.resolve(null);
    return this.model.findById(id).session(session ?? null).exec();
  }

  findManyByIds(
    ids: string[],
    session?: ClientSession,
  ): Promise<InventoryItemDocument[]> {
    const valid = ids
      .filter((id) => Types.ObjectId.isValid(id))
      .map((id) => new Types.ObjectId(id));
    if (!valid.length) return Promise.resolve([]);
    return this.model
      .find({ _id: { $in: valid } })
      .session(session ?? null)
      .exec();
  }

  findByCode(
    code: string,
    excludeId?: string,
  ): Promise<InventoryItemDocument | null> {
    const query: FilterQuery<InventoryItemDocument> = { code };
    if (excludeId && Types.ObjectId.isValid(excludeId)) {
      query._id = { $ne: new Types.ObjectId(excludeId) };
    }
    return this.model.findOne(query).exec();
  }

  /**
   * Página estável por `_id` para varreduras longas: a conferência continua
   * de onde parou sem repetir item nem depender de offset.
   */
  findPageAfter(
    cursor: string | null,
    limit: number,
  ): Promise<InventoryItemDocument[]> {
    const filter: FilterQuery<InventoryItemDocument> =
      cursor && Types.ObjectId.isValid(cursor)
        ? { _id: { $gt: new Types.ObjectId(cursor) } }
        : {};
    return this.model
      .find(filter)
      .select('+sourceKey')
      .sort({ _id: 1 })
      .limit(limit)
      .exec();
  }

  /** Busca pelo vínculo técnico usado por backfills e materializações. */
  findBySourceKey(
    sourceKey: string,
    session?: ClientSession,
  ): Promise<InventoryItemDocument | null> {
    return this.model
      .findOne({ sourceKey })
      .session(session ?? null)
      .exec();
  }

  async create(
    data: Partial<InventoryItem>,
    session?: ClientSession,
  ): Promise<InventoryItemDocument> {
    const [created] = await this.model.create([data], { session });
    return created;
  }

  update(
    id: string,
    data: Partial<InventoryItem>,
    session?: ClientSession,
  ): Promise<InventoryItemDocument | null> {
    if (!Types.ObjectId.isValid(id)) return Promise.resolve(null);
    return this.model
      .findByIdAndUpdate(id, data, {
        new: true,
        runValidators: true,
        session,
      })
      .exec();
  }

  private buildQuery(
    filter: InventoryItemFilter,
  ): FilterQuery<InventoryItemDocument> {
    const query: FilterQuery<InventoryItemDocument> = {};
    if (filter.type) query.type = filter.type;
    if (filter.unit) query.unit = filter.unit;
    if (filter.onlyActive) query.isActive = true;
    if (filter.search?.trim()) {
      const escaped = filter.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const pattern = new RegExp(escaped, 'i');
      query.$or = [{ code: pattern }, { name: pattern }];
    }
    return query;
  }
}
