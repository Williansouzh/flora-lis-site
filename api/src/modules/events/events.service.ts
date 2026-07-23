import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Types } from 'mongoose';
import { ApiEntity } from 'src/common/schema.helpers';
import { slugify } from 'src/common/slugify';
import { CreateEventDto } from './dto/create-event.dto';
import { UpdateEventDto } from './dto/update-event.dto';
import { RegisterDto } from './dto/register.dto';
import { Event, EventDocument } from './schemas/event.schema';
import {
  Registration,
  RegistrationDocument,
} from './schemas/registration.schema';
import { EventsRepository } from './events.repository';

@Injectable()
export class EventsService {
  constructor(private readonly repo: EventsRepository) {}

  findAll(onlyActive = false): Promise<EventDocument[]> {
    return this.repo.findAll(onlyActive);
  }

  /** Listagem paginada para o painel admin. */
  async findAllPaginated(
    page = 1,
    limit = 20,
    onlyActive = false,
  ): Promise<{
    events: ApiEntity<Event>[];
    total: number;
    page: number;
    limit: number;
    pages: number;
  }> {
    const { items, total } = await this.repo.findAllPaginated(
      page,
      limit,
      onlyActive,
    );
    return { events: items, total, page, limit, pages: Math.ceil(total / limit) };
  }

  async findBySlug(slug: string): Promise<EventDocument> {
    const event = await this.repo.findBySlug(slug);
    if (!event) throw new NotFoundException('Evento não encontrado.');
    return event;
  }

  async create(dto: CreateEventDto): Promise<EventDocument> {
    const slug = dto.slug?.trim() ? dto.slug : slugify(dto.title);
    await this.assertSlugAvailable(slug);
    return this.repo.create({ ...dto, slug, registered: 0 });
  }

  async update(id: string, dto: UpdateEventDto): Promise<EventDocument> {
    const current = await this.repo.findById(id);
    if (!current) throw new NotFoundException('Evento não encontrado.');

    if (dto.capacity != null && dto.capacity < current.registered) {
      throw new BadRequestException(
        `A capacidade não pode ser menor que as ${current.registered} inscrições já feitas.`,
      );
    }

    const slug = dto.slug?.trim()
      ? dto.slug
      : dto.title
        ? slugify(dto.title)
        : current.slug;
    if (slug !== current.slug) await this.assertSlugAvailable(slug);

    const updated = await this.repo.update(id, { ...dto, slug });
    if (!updated) throw new NotFoundException('Evento não encontrado.');
    return updated;
  }

  async remove(id: string): Promise<void> {
    const ok = await this.repo.delete(id);
    if (!ok) throw new NotFoundException('Evento não encontrado.');
  }

  /**
   * Inscreve um participante. Reserva a vaga atomicamente e só então persiste
   * a inscrição; se a persistência falhar, libera a vaga (compensação).
   */
  async register(
    id: string,
    dto: RegisterDto,
  ): Promise<{ event: EventDocument; registration: RegistrationDocument }> {
    const event = await this.repo.reserveSpot(id);
    if (!event) {
      const exists = await this.repo.findById(id);
      if (!exists || !exists.isActive) {
        throw new NotFoundException('Evento não encontrado.');
      }
      throw new ConflictException('Evento esgotado. Não há mais vagas.');
    }

    try {
      const registration = await this.repo.createRegistration({
        eventId: new Types.ObjectId(id),
        name: dto.name,
        phone: dto.phone,
        email: dto.email?.trim() ? dto.email : null,
      });
      return { event, registration };
    } catch (err) {
      await this.repo.releaseSpot(id);
      throw err;
    }
  }

  async listRegistrations(
    id: string,
    page = 1,
    limit = 20,
  ): Promise<{
    registrations: ApiEntity<Registration>[];
    total: number;
    page: number;
    limit: number;
    pages: number;
  }> {
    const { items, total } = await this.repo.listRegistrations(id, page, limit);
    return {
      registrations: items,
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    };
  }

  private async assertSlugAvailable(slug: string): Promise<void> {
    const existing = await this.repo.findBySlug(slug);
    if (existing) {
      throw new BadRequestException(`Já existe um evento com o slug "${slug}".`);
    }
  }
}
