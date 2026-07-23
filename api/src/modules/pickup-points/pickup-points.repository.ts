import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { CONFIGURATION_LIST_LIMIT } from 'src/common/collection-limits';
import {
  PickupPoint,
  PickupPointDocument,
} from './schemas/pickup-point.schema';

@Injectable()
export class PickupPointsRepository {
  constructor(
    @InjectModel(PickupPoint.name)
    private readonly model: Model<PickupPointDocument>,
  ) {}

  findAll(onlyActive = false): Promise<PickupPointDocument[]> {
    const query = onlyActive ? { isActive: true } : {};
    return this.model
      .find(query)
      .sort({ name: 1 })
      .limit(CONFIGURATION_LIST_LIMIT)
      .exec();
  }

  findById(id: string): Promise<PickupPointDocument | null> {
    return this.model.findById(id).exec();
  }

  create(data: Partial<PickupPoint>): Promise<PickupPointDocument> {
    return this.model.create(data);
  }

  update(
    id: string,
    data: Partial<PickupPoint>,
  ): Promise<PickupPointDocument | null> {
    return this.model
      .findByIdAndUpdate(id, data, { new: true, runValidators: true })
      .exec();
  }

  async delete(id: string): Promise<boolean> {
    const res = await this.model.findByIdAndDelete(id).exec();
    return res !== null;
  }
}
