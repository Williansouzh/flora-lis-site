import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model, Types } from 'mongoose';
import { SAFETY_LIST_LIMIT } from 'src/common/collection-limits';
import { Collection, CollectionDocument } from './schemas/collection.schema';

@Injectable()
export class CollectionsRepository {
  constructor(
    @InjectModel(Collection.name)
    private readonly model: Model<CollectionDocument>,
  ) {}

  findAll(onlyActive = false): Promise<CollectionDocument[]> {
    return this.model
      .find(onlyActive ? { isActive: true } : {})
      .sort({ startsAt: -1, name: 1, _id: 1 })
      .limit(SAFETY_LIST_LIMIT)
      .exec();
  }

  findById(id: string): Promise<CollectionDocument | null> {
    if (!Types.ObjectId.isValid(id)) return Promise.resolve(null);
    return this.model.findById(id).exec();
  }

  findBySlug(slug: string): Promise<CollectionDocument | null> {
    return this.model.findOne({ slug }).exec();
  }

  async create(
    data: Partial<Collection>,
    session?: ClientSession,
  ): Promise<CollectionDocument> {
    const [created] = await this.model.create([data], { session });
    return created;
  }

  update(
    id: string,
    data: Partial<Collection>,
    session?: ClientSession,
  ): Promise<CollectionDocument | null> {
    if (!Types.ObjectId.isValid(id)) return Promise.resolve(null);
    return this.model
      .findByIdAndUpdate(id, data, { new: true, runValidators: true, session })
      .exec();
  }

  async delete(id: string, session?: ClientSession): Promise<boolean> {
    if (!Types.ObjectId.isValid(id)) return false;
    return (await this.model.findByIdAndDelete(id, { session }).exec()) !== null;
  }
}

