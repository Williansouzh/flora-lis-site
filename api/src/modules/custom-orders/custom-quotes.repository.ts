import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  CustomQuote,
  CustomQuoteDocument,
  QuoteState,
} from './schemas/custom-quote.schema';

@Injectable()
export class CustomQuotesRepository {
  constructor(
    @InjectModel(CustomQuote.name)
    private readonly model: Model<CustomQuoteDocument>,
  ) {}

  listByRequest(requestId: Types.ObjectId): Promise<CustomQuoteDocument[]> {
    return this.model.find({ requestId }).sort({ version: 1 }).exec();
  }

  findById(id: string): Promise<CustomQuoteDocument | null> {
    if (!Types.ObjectId.isValid(id)) return Promise.resolve(null);
    return this.model.findById(id).exec();
  }

  findByVersion(
    requestId: Types.ObjectId,
    version: number,
  ): Promise<CustomQuoteDocument | null> {
    return this.model.findOne({ requestId, version }).exec();
  }

  async nextVersion(requestId: Types.ObjectId): Promise<number> {
    const last = await this.model
      .findOne({ requestId })
      .sort({ version: -1 })
      .select('version')
      .lean()
      .exec();
    return (last?.version ?? 0) + 1;
  }

  async create(data: Partial<CustomQuote>): Promise<CustomQuoteDocument> {
    const [created] = await this.model.create([data]);
    return created;
  }

  /** Rascunho ainda pode ser corrigido; versão publicada, não. */
  updateDraft(
    id: Types.ObjectId,
    data: Partial<CustomQuote>,
  ): Promise<CustomQuoteDocument | null> {
    return this.model
      .findOneAndUpdate({ _id: id, state: 'draft' }, { $set: data }, { new: true })
      .exec();
  }

  publish(
    id: Types.ObjectId,
    responseTokenHash: string,
    validUntil: Date,
  ): Promise<CustomQuoteDocument | null> {
    return this.model
      .findOneAndUpdate(
        { _id: id, state: 'draft' },
        {
          $set: {
            state: 'published',
            responseTokenHash,
            validUntil,
            publishedAt: new Date(),
          },
        },
        { new: true },
      )
      .exec();
  }

  /** Sai de `published` uma única vez: resposta e expiração não empatam. */
  decide(
    id: Types.ObjectId,
    state: Extract<QuoteState, 'accepted' | 'rejected' | 'expired'>,
    reason: string,
  ): Promise<CustomQuoteDocument | null> {
    return this.model
      .findOneAndUpdate(
        { _id: id, state: 'published' },
        { $set: { state, decisionReason: reason, decidedAt: new Date() } },
        { new: true },
      )
      .exec();
  }

  /** Converte a partir de `accepted` e carimba o pedido, uma vez só. */
  convert(
    id: Types.ObjectId,
    orderId: Types.ObjectId,
  ): Promise<CustomQuoteDocument | null> {
    return this.model
      .findOneAndUpdate(
        { _id: id, state: 'accepted', convertedOrderId: null },
        { $set: { state: 'converted', convertedOrderId: orderId } },
        { new: true },
      )
      .exec();
  }

  findExpired(now: Date, limit: number): Promise<CustomQuoteDocument[]> {
    return this.model
      .find({ state: 'published', validUntil: { $lte: now } })
      .limit(limit)
      .exec();
  }
}
