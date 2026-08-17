import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model, Types } from 'mongoose';
import {
  VariantInventoryLink,
  VariantInventoryLinkDocument,
} from './schemas/variant-inventory-link.schema';

@Injectable()
export class VariantInventoryLinksRepository {
  constructor(
    @InjectModel(VariantInventoryLink.name)
    private readonly model: Model<VariantInventoryLinkDocument>,
  ) {}

  findByVariantId(
    variantId: string,
    session?: ClientSession,
  ): Promise<VariantInventoryLinkDocument | null> {
    return this.model
      .findOne({ variantId })
      .session(session ?? null)
      .exec();
  }

  countActiveByInventoryItem(inventoryItemId: string): Promise<number> {
    if (!Types.ObjectId.isValid(inventoryItemId)) return Promise.resolve(0);
    return this.model.countDocuments({
      inventoryItemId: new Types.ObjectId(inventoryItemId),
      isActive: true,
    });
  }

  upsertForVariant(
    input: {
      productId: string;
      variantId: string;
      inventoryItemId: string;
      isActive: boolean;
    },
    session?: ClientSession,
  ): Promise<VariantInventoryLinkDocument> {
    return this.model
      .findOneAndUpdate(
        { variantId: input.variantId },
        {
          $set: {
            productId: new Types.ObjectId(input.productId),
            inventoryItemId: new Types.ObjectId(input.inventoryItemId),
            isActive: input.isActive,
          },
          $setOnInsert: { variantId: input.variantId },
        },
        {
          upsert: true,
          new: true,
          runValidators: true,
          setDefaultsOnInsert: true,
          session,
        },
      )
      .exec();
  }
}

