import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  AvailabilityQuote,
  AvailabilityQuoteDocument,
} from './schemas/availability-quote.schema';

@Injectable()
export class AvailabilityRepository {
  constructor(
    @InjectModel(AvailabilityQuote.name)
    private readonly model: Model<AvailabilityQuoteDocument>,
  ) {}

  findById(id: string): Promise<AvailabilityQuoteDocument | null> {
    if (!Types.ObjectId.isValid(id)) return Promise.resolve(null);
    return this.model.findById(id).exec();
  }

  async create(
    data: Partial<AvailabilityQuote>,
  ): Promise<AvailabilityQuoteDocument> {
    const [created] = await this.model.create([data]);
    return created;
  }
}
