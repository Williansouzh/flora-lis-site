import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model, Types } from 'mongoose';
import {
  DeliveryPromise,
  DeliveryPromiseDocument,
} from './schemas/delivery-promise.schema';

@Injectable()
export class DeliveryPromiseRepository {
  constructor(
    @InjectModel(DeliveryPromise.name)
    private readonly model: Model<DeliveryPromiseDocument>,
  ) {}

  async create(
    data: Partial<DeliveryPromise>,
  ): Promise<DeliveryPromiseDocument> {
    const [created] = await this.model.create([data]);
    return created;
  }

  findById(
    id: string,
    session?: ClientSession,
  ): Promise<DeliveryPromiseDocument | null> {
    if (!Types.ObjectId.isValid(id)) return Promise.resolve(null);
    return this.model.findById(id).session(session ?? null).exec();
  }

  /**
   * Aceita a promessa uma única vez. A escrita condicional em `quoted` é o
   * que impede dois pedidos nascerem da mesma cotação.
   */
  accept(
    id: Types.ObjectId,
    orderId: string,
    session?: ClientSession,
  ): Promise<DeliveryPromiseDocument | null> {
    return this.model
      .findOneAndUpdate(
        { _id: id, state: 'quoted' },
        { $set: { state: 'accepted', acceptedOrderId: orderId } },
        { new: true, session },
      )
      .exec();
  }

  /** Marca como expirada para a leitura administrativa e o evento. */
  expire(
    id: Types.ObjectId,
    session?: ClientSession,
  ): Promise<DeliveryPromiseDocument | null> {
    return this.model
      .findOneAndUpdate(
        { _id: id, state: 'quoted' },
        { $set: { state: 'expired' } },
        { new: true, session },
      )
      .exec();
  }
}
