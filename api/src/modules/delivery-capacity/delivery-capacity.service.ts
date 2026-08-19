import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ClientSession, Types } from 'mongoose';
import { OutboxRepository } from '../outbox/outbox.repository';
import { DeliveryZonesService } from '../delivery-zones/delivery-zones.service';
import { DeliveryCapacityRepository } from './delivery-capacity.repository';
import {
  resolveCapacity,
  type CapacityRuleLike,
  type EffectiveCapacity,
} from './delivery-capacity.resolver';
import {
  DELIVERY_WINDOWS,
  DeliveryWindow,
  cutoffAt,
  isCalendarDate,
  weekdayOf,
} from './delivery-windows';
import { DeliveryCapacityRuleDocument } from './schemas/delivery-capacity-rule.schema';
import { DeliverySlotDocument } from './schemas/delivery-slot.schema';

/** Tentativas de CAS antes de considerar o slot disputado. */
const CAS_ATTEMPTS = 3;

export interface WindowAvailability {
  window: DeliveryWindow;
  /** Null = sem regra: capacidade ilimitada, como antes da capacidade existir. */
  capacity: number | null;
  reserved: number;
  available: number | null;
  /** Data comemorativa fechada, feriado, folga. */
  blocked: boolean;
  /** Prazo final para pedir nesta janela. */
  cutoffAt: string;
  /** Já passou do prazo. */
  closed: boolean;
}

export interface CapacityRuleInput {
  kind?: 'recurring' | 'date' | 'blackout';
  weekday?: number;
  date?: string;
  window?: DeliveryWindow;
  zoneId?: string;
  capacity?: number;
  cutoffMinutes?: number;
  isActive?: boolean;
  note?: string;
}

export interface SlotReservationInput {
  orderId: string;
  date: string;
  window: DeliveryWindow;
  zipCode: string | null;
}

/**
 * Capacidade de entrega (D-017).
 *
 * A regra central é conservadora: **ausência de regra é ilimitado**. Uma loja
 * que nunca configurou capacidade continua vendendo como antes, e habilitar o
 * controle é cadastrar a primeira regra — não ligar uma flag global que
 * ninguém sabe se está ligada.
 */
@Injectable()
export class DeliveryCapacityService {
  private readonly logger = new Logger(DeliveryCapacityService.name);

  constructor(
    private readonly repo: DeliveryCapacityRepository,
    private readonly zones: DeliveryZonesService,
    private readonly outbox: OutboxRepository,
  ) {}

  listRules(): Promise<DeliveryCapacityRuleDocument[]> {
    return this.repo.listRules();
  }

  async createRule(
    data: CapacityRuleInput,
  ): Promise<DeliveryCapacityRuleDocument> {
    this.assertRuleShape(data);
    const rule = await this.repo.createRule(this.toDocument(data));
    await this.publishRuleChange(rule, rule.kind === 'blackout'
      ? 'delivery.blackout.created'
      : 'delivery.slot.capacity-changed');
    return rule;
  }

  async updateRule(
    id: string,
    data: CapacityRuleInput,
  ): Promise<DeliveryCapacityRuleDocument> {
    const current = await this.repo.findRule(id);
    if (!current) throw new NotFoundException('Regra não encontrada.');
    this.assertRuleShape({
      kind: current.kind,
      weekday: current.weekday ?? undefined,
      date: current.date ?? undefined,
      ...data,
    });
    const rule = await this.repo.updateRule(id, this.toDocument(data));
    if (!rule) throw new NotFoundException('Regra não encontrada.');
    await this.publishRuleChange(rule, 'delivery.slot.capacity-changed');
    return rule;
  }

  async removeRule(id: string): Promise<void> {
    const removed = await this.repo.deleteRule(id);
    if (!removed) throw new NotFoundException('Regra não encontrada.');
    await this.publishRuleChange(removed, 'delivery.slot.capacity-changed');
  }

  /** Disponibilidade de cada janela do dia, já considerando prazo e lotação. */
  async availability(
    date: string,
    zipCode?: string,
  ): Promise<WindowAvailability[]> {
    if (!isCalendarDate(date)) {
      throw new BadRequestException('Data inválida: use o formato AAAA-MM-DD.');
    }
    const zoneId = await this.resolveZoneId(zipCode ?? null);
    const rules = await this.loadRules(date);
    const now = new Date();

    const windows: WindowAvailability[] = [];
    for (const window of DELIVERY_WINDOWS) {
      const effective = this.effectiveFor(rules, date, window, zoneId);
      const deadline = cutoffAt(date, window, effective?.cutoffMinutes ?? 0);
      const slot = effective
        ? await this.repo.findSlot(
            date,
            window,
            this.slotZoneId(effective),
            undefined,
          )
        : null;
      const reserved = slot?.reserved ?? 0;
      const capacity = effective ? effective.capacity : null;
      windows.push({
        window,
        capacity,
        reserved,
        available: capacity === null ? null : Math.max(0, capacity - reserved),
        blocked: effective?.blocked ?? false,
        cutoffAt: deadline.toISOString(),
        closed: deadline.getTime() <= now.getTime(),
      });
    }
    return windows;
  }

  /**
   * Toma a vaga do pedido. Sem regra, não há vaga a tomar — e essa é a única
   * situação em que o checkout segue sem reserva.
   */
  async reserveForOrder(
    input: SlotReservationInput,
    session?: ClientSession,
  ): Promise<DeliverySlotDocument | null> {
    if (!isCalendarDate(input.date)) return null;

    const zoneId = await this.resolveZoneId(input.zipCode);
    const rules = await this.loadRules(input.date, session);
    const effective = this.effectiveFor(rules, input.date, input.window, zoneId);
    if (!effective) return null;

    if (effective.blocked) {
      throw new ConflictException(
        'A loja não entrega nesta data. Escolha outra data de entrega.',
      );
    }
    const deadline = cutoffAt(input.date, input.window, effective.cutoffMinutes);
    if (deadline.getTime() <= Date.now()) {
      throw new ConflictException(
        'O prazo para esta janela de entrega já passou. Escolha outro horário.',
      );
    }

    const slotZoneId = this.slotZoneId(effective);
    const key = `order:${input.orderId}:slot`;
    const { reservation, created } = await this.repo.createReservation(
      {
        slotId: new Types.ObjectId(),
        orderId: input.orderId,
        date: input.date,
        window: input.window,
        zoneId: slotZoneId,
        idempotencyKey: key,
      },
      session,
    );
    if (!created) return null;

    const slot = await this.holdWithRetry(
      input,
      effective,
      slotZoneId,
      session,
    );
    if (!slot) {
      await this.repo.releaseReservation(
        reservation._id as Types.ObjectId,
        session,
      );
      throw new ConflictException(
        'Esta janela de entrega está lotada. Escolha outro horário.',
      );
    }

    await this.repo.updateReservationSlot(
      reservation._id as Types.ObjectId,
      slot._id as Types.ObjectId,
      session,
    );
    await this.publishSlot('delivery.slot.reserved', slot, input.orderId, session);
    return slot;
  }

  /** Pedido cancelado devolve a vaga para quem ainda quer comprar. */
  async releaseForOrder(
    orderId: string,
    session?: ClientSession,
  ): Promise<void> {
    const held = await this.repo.findHeldByOrder(orderId, session);
    for (const reservation of held) {
      const released = await this.repo.releaseReservation(
        reservation._id as Types.ObjectId,
        session,
      );
      if (!released) continue;
      const slot = await this.repo.releaseSlot(reservation.slotId, session);
      if (slot) {
        await this.publishSlot('delivery.slot.released', slot, orderId, session);
      }
    }
  }

  private async holdWithRetry(
    input: SlotReservationInput,
    effective: EffectiveCapacity,
    slotZoneId: Types.ObjectId | null,
    session?: ClientSession,
  ): Promise<DeliverySlotDocument | null> {
    for (let attempt = 0; attempt < CAS_ATTEMPTS; attempt += 1) {
      const slot = await this.repo.ensureSlot(
        input.date,
        input.window,
        slotZoneId,
        effective.capacity,
        session,
      );
      const held = await this.repo.holdSlot(
        slot._id as Types.ObjectId,
        slot.version,
        session,
      );
      if (held) return held;
      if (slot.reserved >= slot.capacity) return null;
    }
    return null;
  }

  private async loadRules(
    date: string,
    session?: ClientSession,
  ): Promise<CapacityRuleLike[]> {
    const rules = await this.repo.findRulesFor(date, weekdayOf(date), session);
    return rules.map((rule) => ({
      id: rule.id as string,
      kind: rule.kind,
      weekday: rule.weekday,
      date: rule.date,
      window: rule.window,
      zoneId: rule.zoneId ? String(rule.zoneId) : null,
      capacity: rule.capacity,
      cutoffMinutes: rule.cutoffMinutes,
      isActive: rule.isActive,
      updatedAt: (rule as { updatedAt?: Date }).updatedAt,
    }));
  }

  private effectiveFor(
    rules: CapacityRuleLike[],
    date: string,
    window: DeliveryWindow,
    zoneId: string | null,
  ): EffectiveCapacity | null {
    return resolveCapacity(rules, {
      date,
      weekday: weekdayOf(date),
      window,
      zoneId,
    });
  }

  private slotZoneId(effective: EffectiveCapacity): Types.ObjectId | null {
    return effective.zoneId ? new Types.ObjectId(effective.zoneId) : null;
  }

  private async resolveZoneId(zipCode: string | null): Promise<string | null> {
    if (!zipCode) return null;
    try {
      const zone = await this.zones.findByZip(zipCode);
      return zone ? String(zone._id) : null;
    } catch {
      // CEP inválido não é problema de capacidade: cai na regra sem zona.
      return null;
    }
  }

  /** Converte a entrada da API no documento, com a zona já como ObjectId. */
  private toDocument(data: CapacityRuleInput): Record<string, unknown> {
    const document: Record<string, unknown> = { ...data };
    if ('zoneId' in data) {
      document.zoneId = data.zoneId ? new Types.ObjectId(data.zoneId) : null;
    }
    return document;
  }

  private assertRuleShape(data: CapacityRuleInput): void {
    if (data.kind === 'recurring' && data.weekday == null) {
      throw new BadRequestException('Informe o dia da semana da regra.');
    }
    if (data.kind !== 'recurring') {
      if (!data.date || !isCalendarDate(data.date)) {
        throw new BadRequestException('Informe a data no formato AAAA-MM-DD.');
      }
    }
  }

  private async publishRuleChange(
    rule: DeliveryCapacityRuleDocument,
    type: 'delivery.slot.capacity-changed' | 'delivery.blackout.created',
  ): Promise<void> {
    await this.outbox.enqueue({
      type,
      aggregateId: rule.id as string,
      deduplicationKey: `${type}:${rule.id as string}:${Date.now()}`,
      payload: {
        ruleId: rule.id as string,
        kind: rule.kind,
        weekday: rule.weekday,
        date: rule.date,
        window: rule.window,
        zoneId: rule.zoneId ? String(rule.zoneId) : null,
        capacity: rule.capacity,
        cutoffMinutes: rule.cutoffMinutes,
        isActive: rule.isActive,
      },
    });
  }

  private async publishSlot(
    type: 'delivery.slot.reserved' | 'delivery.slot.released',
    slot: DeliverySlotDocument,
    orderId: string,
    session?: ClientSession,
  ): Promise<void> {
    await this.outbox.enqueue(
      {
        type,
        aggregateId: String(slot._id),
        deduplicationKey: `${type}:${String(slot._id)}:${orderId}`,
        payload: {
          slotId: String(slot._id),
          orderId,
          date: slot.date,
          window: slot.window,
          zoneId: slot.zoneId ? String(slot.zoneId) : null,
          capacity: slot.capacity,
          reserved: slot.reserved,
        },
      },
      session,
    );
  }
}
