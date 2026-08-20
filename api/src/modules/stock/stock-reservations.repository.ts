import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model, Types } from 'mongoose';
import {
  ReservationOwnerType,
  StockReservation,
  StockReservationDocument,
} from './schemas/stock-reservation.schema';

export interface CreateReservationInput {
  inventoryItemId: Types.ObjectId;
  locationId: Types.ObjectId;
  ownerType: ReservationOwnerType;
  ownerId: string;
  productId: Types.ObjectId | null;
  quantity: number;
  idempotencyKey: string;
  expiresAt: Date;
  reason: string;
}

@Injectable()
export class StockReservationsRepository {
  constructor(
    @InjectModel(StockReservation.name)
    private readonly model: Model<StockReservationDocument>,
  ) {}

  /** Cria a reserva uma única vez por comando; replay devolve a existente. */
  async create(
    input: CreateReservationInput,
    session?: ClientSession,
  ): Promise<{ reservation: StockReservationDocument; created: boolean }> {
    const existing = await this.findByKey(input.idempotencyKey, session);
    if (existing) return { reservation: existing, created: false };

    try {
      const [reservation] = await this.model.create([input], { session });
      return { reservation, created: true };
    } catch (err) {
      if ((err as { code?: number }).code !== 11000) throw err;
      const raced = await this.findByKey(input.idempotencyKey, session);
      if (!raced) throw err;
      return { reservation: raced, created: false };
    }
  }

  findByKey(
    idempotencyKey: string,
    session?: ClientSession,
  ): Promise<StockReservationDocument | null> {
    return this.model
      .findOne({ idempotencyKey })
      .session(session ?? null)
      .exec();
  }

  findById(id: string): Promise<StockReservationDocument | null> {
    if (!Types.ObjectId.isValid(id)) return Promise.resolve(null);
    return this.model.findById(id).exec();
  }

  /** Reservas ainda segurando saldo, para diagnóstico e suporte. */
  listHeld(limit = 100): Promise<StockReservationDocument[]> {
    return this.model
      .find({ state: 'held' })
      .sort({ expiresAt: 1 })
      .limit(limit)
      .exec();
  }

  findHeldByOwner(
    ownerType: ReservationOwnerType,
    ownerId: string,
  ): Promise<StockReservationDocument[]> {
    return this.model.find({ ownerType, ownerId, state: 'held' }).exec();
  }

  findExpired(now: Date, limit: number): Promise<StockReservationDocument[]> {
    return this.model
      .find({ state: 'held', expiresAt: { $lte: now } })
      .sort({ expiresAt: 1 })
      .limit(limit)
      .exec();
  }

  /**
   * Sai de `held` uma única vez. Quem consegue a escrita é quem devolve ou
   * consome o saldo — o perdedor da corrida não mexe no saldo duas vezes.
   */
  settle(
    id: Types.ObjectId,
    state: 'committed' | 'released' | 'expired',
    reason: string,
    session?: ClientSession,
  ): Promise<StockReservationDocument | null> {
    return this.model
      .findOneAndUpdate(
        { _id: id, state: 'held' },
        { $set: { state, settledAt: new Date(), reason } },
        { new: true, session },
      )
      .exec();
  }
}
