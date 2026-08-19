import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model, Types } from 'mongoose';
import { CONFIGURATION_LIST_LIMIT } from 'src/common/collection-limits';
import { DeliveryWindow } from './delivery-windows';
import {
  DeliveryCapacityRule,
  DeliveryCapacityRuleDocument,
} from './schemas/delivery-capacity-rule.schema';
import {
  DeliverySlot,
  DeliverySlotDocument,
} from './schemas/delivery-slot.schema';
import {
  SlotReservation,
  SlotReservationDocument,
} from './schemas/slot-reservation.schema';

@Injectable()
export class DeliveryCapacityRepository {
  constructor(
    @InjectModel(DeliveryCapacityRule.name)
    private readonly rules: Model<DeliveryCapacityRuleDocument>,
    @InjectModel(DeliverySlot.name)
    private readonly slots: Model<DeliverySlotDocument>,
    @InjectModel(SlotReservation.name)
    private readonly reservations: Model<SlotReservationDocument>,
  ) {}

  listRules(): Promise<DeliveryCapacityRuleDocument[]> {
    return this.rules
      .find()
      .sort({ kind: 1, date: 1, weekday: 1 })
      .limit(CONFIGURATION_LIST_LIMIT)
      .exec();
  }

  /** Regras que podem valer para a data: recorrentes do dia + overrides. */
  findRulesFor(
    date: string,
    weekday: number,
    session?: ClientSession,
  ): Promise<DeliveryCapacityRuleDocument[]> {
    return this.rules
      .find({
        isActive: true,
        $or: [{ kind: 'recurring', weekday }, { date }],
      })
      .session(session ?? null)
      .exec();
  }

  createRule(
    data: Partial<DeliveryCapacityRule>,
  ): Promise<DeliveryCapacityRuleDocument> {
    return this.rules.create(data);
  }

  findRule(id: string): Promise<DeliveryCapacityRuleDocument | null> {
    if (!Types.ObjectId.isValid(id)) return Promise.resolve(null);
    return this.rules.findById(id).exec();
  }

  updateRule(
    id: string,
    data: Partial<DeliveryCapacityRule>,
  ): Promise<DeliveryCapacityRuleDocument | null> {
    if (!Types.ObjectId.isValid(id)) return Promise.resolve(null);
    return this.rules
      .findByIdAndUpdate(id, data, { new: true, runValidators: true })
      .exec();
  }

  deleteRule(id: string): Promise<DeliveryCapacityRuleDocument | null> {
    if (!Types.ObjectId.isValid(id)) return Promise.resolve(null);
    return this.rules.findByIdAndDelete(id).exec();
  }

  findSlot(
    date: string,
    window: DeliveryWindow,
    zoneId: Types.ObjectId | null,
    session?: ClientSession,
  ): Promise<DeliverySlotDocument | null> {
    return this.slots
      .findOne({ date, window, zoneId })
      .session(session ?? null)
      .exec();
  }

  /** Materializa o slot da regra vigente uma única vez. */
  async ensureSlot(
    date: string,
    window: DeliveryWindow,
    zoneId: Types.ObjectId | null,
    capacity: number,
    session?: ClientSession,
  ): Promise<DeliverySlotDocument> {
    const existing = await this.findSlot(date, window, zoneId, session);
    if (existing) return existing;

    try {
      const [created] = await this.slots.create(
        [{ date, window, zoneId, capacity, reserved: 0, version: 0 }],
        { session },
      );
      return created;
    } catch (err) {
      if ((err as { code?: number }).code !== 11000) throw err;
      const raced = await this.findSlot(date, window, zoneId, session);
      if (!raced) throw err;
      return raced;
    }
  }

  /**
   * Toma uma vaga com compare-and-swap. O filtro exige versão esperada E vaga
   * livre: dois pedidos simultâneos no último horário de Dia das Mães não
   * conseguem passar juntos.
   */
  holdSlot(
    slotId: Types.ObjectId,
    expectedVersion: number,
    session?: ClientSession,
  ): Promise<DeliverySlotDocument | null> {
    return this.slots
      .findOneAndUpdate(
        {
          _id: slotId,
          version: expectedVersion,
          $expr: { $lt: ['$reserved', '$capacity'] },
        },
        { $inc: { reserved: 1, version: 1 } },
        { new: true, session },
      )
      .exec();
  }

  releaseSlot(
    slotId: Types.ObjectId,
    session?: ClientSession,
  ): Promise<DeliverySlotDocument | null> {
    return this.slots
      .findOneAndUpdate(
        { _id: slotId, reserved: { $gte: 1 } },
        { $inc: { reserved: -1, version: 1 } },
        { new: true, session },
      )
      .exec();
  }

  /** Atualiza a capacidade de um slot já materializado, nunca abaixo do uso. */
  updateSlotCapacity(
    slotId: Types.ObjectId,
    capacity: number,
  ): Promise<DeliverySlotDocument | null> {
    return this.slots
      .findOneAndUpdate(
        { _id: slotId, reserved: { $lte: capacity } },
        { $set: { capacity }, $inc: { version: 1 } },
        { new: true },
      )
      .exec();
  }

  async createReservation(
    data: Partial<SlotReservation>,
    session?: ClientSession,
  ): Promise<{ reservation: SlotReservationDocument; created: boolean }> {
    const key = data.idempotencyKey as string;
    const existing = await this.findReservation(key, session);
    if (existing) return { reservation: existing, created: false };

    try {
      const [reservation] = await this.reservations.create([data], { session });
      return { reservation, created: true };
    } catch (err) {
      if ((err as { code?: number }).code !== 11000) throw err;
      const raced = await this.findReservation(key, session);
      if (!raced) throw err;
      return { reservation: raced, created: false };
    }
  }

  findReservation(
    idempotencyKey: string,
    session?: ClientSession,
  ): Promise<SlotReservationDocument | null> {
    return this.reservations
      .findOne({ idempotencyKey })
      .session(session ?? null)
      .exec();
  }

  /** Liga a reserva ao slot materializado depois do CAS de vaga. */
  updateReservationSlot(
    id: Types.ObjectId,
    slotId: Types.ObjectId,
    session?: ClientSession,
  ): Promise<SlotReservationDocument | null> {
    return this.reservations
      .findOneAndUpdate({ _id: id }, { $set: { slotId } }, { new: true, session })
      .exec();
  }

  findHeldByOrder(
    orderId: string,
    session?: ClientSession,
  ): Promise<SlotReservationDocument[]> {
    return this.reservations
      .find({ orderId, state: 'held' })
      .session(session ?? null)
      .exec();
  }

  /** Sai de `held` uma única vez: quem perde a corrida não devolve vaga. */
  releaseReservation(
    id: Types.ObjectId,
    session?: ClientSession,
  ): Promise<SlotReservationDocument | null> {
    return this.reservations
      .findOneAndUpdate(
        { _id: id, state: 'held' },
        { $set: { state: 'released', releasedAt: new Date() } },
        { new: true, session },
      )
      .exec();
  }
}
