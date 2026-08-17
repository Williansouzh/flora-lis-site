import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model, Types } from 'mongoose';
import {
  CollectionProduct,
  CollectionProductDocument,
} from './schemas/collection-product.schema';

@Injectable()
export class CollectionProductsRepository {
  constructor(
    @InjectModel(CollectionProduct.name)
    private readonly model: Model<CollectionProductDocument>,
  ) {}

  async findProductIds(collectionId: string): Promise<string[]> {
    if (!Types.ObjectId.isValid(collectionId)) return [];
    const memberships = await this.model
      .find({ collectionId: new Types.ObjectId(collectionId) })
      .sort({ position: 1, _id: 1 })
      .select('productId')
      .lean()
      .exec();
    return memberships.map((membership) => String(membership.productId));
  }

  async findCollectionIdsByProduct(
    productId: string,
    session?: ClientSession,
  ): Promise<string[]> {
    if (!Types.ObjectId.isValid(productId)) return [];
    const memberships = await this.model
      .find({ productId: new Types.ObjectId(productId) })
      .session(session ?? null)
      .select('collectionId')
      .lean()
      .exec();
    return memberships.map((membership) => String(membership.collectionId));
  }

  async replace(
    collectionId: string,
    productIds: string[],
    session?: ClientSession,
  ): Promise<void> {
    const id = new Types.ObjectId(collectionId);
    await this.model.deleteMany({ collectionId: id }).session(session ?? null);
    if (!productIds.length) return;
    await this.model.insertMany(
      productIds.map((productId, position) => ({
        collectionId: id,
        productId: new Types.ObjectId(productId),
        position,
      })),
      { session },
    );
  }

  async deleteByCollection(
    collectionId: string,
    session?: ClientSession,
  ): Promise<void> {
    if (!Types.ObjectId.isValid(collectionId)) return;
    await this.model
      .deleteMany({ collectionId: new Types.ObjectId(collectionId) })
      .session(session ?? null);
  }

  async deleteByProduct(
    productId: string,
    session?: ClientSession,
  ): Promise<void> {
    if (!Types.ObjectId.isValid(productId)) return;
    await this.model
      .deleteMany({ productId: new Types.ObjectId(productId) })
      .session(session ?? null);
  }
}
