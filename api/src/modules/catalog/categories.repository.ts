import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model, Types } from 'mongoose';
import { SAFETY_LIST_LIMIT } from 'src/common/collection-limits';
import { Category, CategoryDocument } from './schemas/category.schema';

@Injectable()
export class CategoriesRepository {
  constructor(
    @InjectModel(Category.name)
    private readonly model: Model<CategoryDocument>,
  ) {}

  findAll(onlyActive = false): Promise<CategoryDocument[]> {
    return this.model
      .find(onlyActive ? { isActive: true } : {})
      .sort({ name: 1, _id: 1 })
      .limit(SAFETY_LIST_LIMIT)
      .exec();
  }

  findById(id: string): Promise<CategoryDocument | null> {
    if (!Types.ObjectId.isValid(id)) return Promise.resolve(null);
    return this.model.findById(id).exec();
  }

  findBySlug(slug: string): Promise<CategoryDocument | null> {
    return this.model.findOne({ slug }).exec();
  }

  findManyByIds(ids: string[]): Promise<CategoryDocument[]> {
    const valid = ids.filter((id) => Types.ObjectId.isValid(id));
    if (!valid.length) return Promise.resolve([]);
    return this.model.find({ _id: { $in: valid } }).exec();
  }

  async create(
    data: Partial<Category>,
    session?: ClientSession,
  ): Promise<CategoryDocument> {
    const [created] = await this.model.create([data], { session });
    return created;
  }

  update(
    id: string,
    data: Partial<Category>,
    session?: ClientSession,
  ): Promise<CategoryDocument | null> {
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

