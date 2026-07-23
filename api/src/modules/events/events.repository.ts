import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model, Types } from 'mongoose';
import { SAFETY_LIST_LIMIT } from 'src/common/collection-limits';
import { ApiEntity, toApiEntity } from 'src/common/schema.helpers';
import { Event, EventDocument } from './schemas/event.schema';
import {
  Registration,
  RegistrationDocument,
} from './schemas/registration.schema';

@Injectable()
export class EventsRepository {
  constructor(
    @InjectModel(Event.name) private readonly eventModel: Model<EventDocument>,
    @InjectModel(Registration.name)
    private readonly registrationModel: Model<RegistrationDocument>,
  ) {}

  findAll(onlyActive = false): Promise<EventDocument[]> {
    const query: FilterQuery<EventDocument> = onlyActive ? { isActive: true } : {};
    return this.eventModel
      .find(query)
      .sort({ date: -1 })
      .limit(SAFETY_LIST_LIMIT)
      .exec();
  }

  /** Página de eventos (admin — inclui inativos). */
  async findAllPaginated(
    page = 1,
    limit = 20,
    onlyActive = false,
  ): Promise<{ items: ApiEntity<Event>[]; total: number }> {
    const query: FilterQuery<EventDocument> = onlyActive
      ? { isActive: true }
      : {};
    const [documents, total] = await Promise.all([
      this.eventModel
        .find(query)
        .sort({ date: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      this.eventModel.countDocuments(query),
    ]);
    return { items: documents.map(toApiEntity), total };
  }

  findById(id: string): Promise<EventDocument | null> {
    return this.eventModel.findById(id).exec();
  }

  findBySlug(slug: string): Promise<EventDocument | null> {
    return this.eventModel.findOne({ slug }).exec();
  }

  create(data: Partial<Event>): Promise<EventDocument> {
    return this.eventModel.create(data);
  }

  update(id: string, data: Partial<Event>): Promise<EventDocument | null> {
    return this.eventModel
      .findByIdAndUpdate(id, data, { new: true, runValidators: true })
      .exec();
  }

  async delete(id: string): Promise<boolean> {
    const res = await this.eventModel.findByIdAndDelete(id).exec();
    return res !== null;
  }

  /**
   * Reserva UMA vaga de forma atômica: só incrementa se o evento estiver ativo
   * e ainda houver vaga (`registered < capacity`). Retorna o evento atualizado
   * ou `null` se esgotado/inativo. Evita corrida de concorrência.
   */
  reserveSpot(id: string): Promise<EventDocument | null> {
    return this.eventModel
      .findOneAndUpdate(
        {
          _id: id,
          isActive: true,
          $expr: { $lt: ['$registered', '$capacity'] },
        },
        { $inc: { registered: 1 } },
        { new: true },
      )
      .exec();
  }

  /** Compensa a vaga reservada caso a persistência da inscrição falhe. */
  releaseSpot(id: string): Promise<unknown> {
    return this.eventModel
      .updateOne({ _id: id }, { $inc: { registered: -1 } })
      .exec();
  }

  createRegistration(
    data: Partial<Registration>,
  ): Promise<RegistrationDocument> {
    return this.registrationModel.create(data);
  }

  async listRegistrations(
    eventId: string,
    page = 1,
    limit = 20,
  ): Promise<{ items: ApiEntity<Registration>[]; total: number }> {
    const query = { eventId: new Types.ObjectId(eventId) };
    const [documents, total] = await Promise.all([
      this.registrationModel
        .find(query)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      this.registrationModel.countDocuments(query),
    ]);
    return { items: documents.map(toApiEntity), total };
  }
}
