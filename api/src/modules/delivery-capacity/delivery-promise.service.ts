import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { ClientSession, Types } from 'mongoose';
import { OutboxRepository } from '../outbox/outbox.repository';
import { DeliveryZonesService } from '../delivery-zones/delivery-zones.service';
import { SettingsService } from '../settings/settings.service';
import { DeliveryCapacityService } from './delivery-capacity.service';
import { DeliveryPromiseRepository } from './delivery-promise.repository';
import { DeliveryWindow, isCalendarDate } from './delivery-windows';
import {
  DeliveryPromiseDocument,
  DeliveryPromiseMethod,
  PromiseReason,
} from './schemas/delivery-promise.schema';

/** Validade da cotação: curta o bastante para não virar promessa velha. */
const PROMISE_TTL_MS = 30 * 60_000;

export interface QuotePromiseInput {
  method: DeliveryPromiseMethod;
  zipCode?: string;
  date: string;
  window?: DeliveryWindow;
}

export interface PromiseSnapshot {
  promiseVersion: 'delivery-promise/v1';
  promiseId: string;
  method: DeliveryPromiseMethod;
  zoneId: string | null;
  zoneName: string;
  fee: number;
  date: string;
  window: DeliveryWindow | null;
  quotedAt: Date;
}

/**
 * Cotação de entrega verificável (D-016).
 *
 * A promessa nasce com identidade, motivo e prazo: sem isso, "a taxa era R$ 15
 * quando eu comprei" é uma discussão sem árbitro. O documento é descartável e
 * expira; o que vira compromisso é o snapshot congelado no pedido.
 */
@Injectable()
export class DeliveryPromiseService {
  constructor(
    private readonly promises: DeliveryPromiseRepository,
    private readonly zones: DeliveryZonesService,
    private readonly capacity: DeliveryCapacityService,
    private readonly settings: SettingsService,
    private readonly outbox: OutboxRepository,
  ) {}

  async quote(input: QuotePromiseInput): Promise<DeliveryPromiseDocument> {
    if (!isCalendarDate(input.date)) {
      throw new BadRequestException('Data inválida: use o formato AAAA-MM-DD.');
    }

    const reasons: PromiseReason[] = [];
    const { fee, zoneId, zoneName } = await this.resolveFee(input, reasons);
    const { available, window } = await this.resolveAvailability(input, reasons);

    const promise = await this.promises.create({
      method: input.method,
      zipCode: (input.zipCode ?? '').replace(/\D/g, '').slice(0, 8),
      zoneId,
      zoneName,
      fee,
      date: input.date,
      window,
      available,
      reasons,
      state: 'quoted',
      expiresAt: new Date(Date.now() + PROMISE_TTL_MS),
    });

    await this.publish('delivery.promise.quoted', promise);
    return promise;
  }

  /**
   * Congela a promessa no pedido. Recusa cotação vencida, já usada ou que não
   * corresponde ao que está sendo comprado — promessa é compromisso, não
   * sugestão.
   */
  async accept(
    promiseId: string,
    order: {
      orderId: string;
      method: DeliveryPromiseMethod;
      date: string | null;
      window: DeliveryWindow | null;
    },
    session?: ClientSession,
  ): Promise<PromiseSnapshot> {
    const promise = await this.promises.findById(promiseId, session);
    if (!promise) {
      throw new BadRequestException('Cotação de entrega não encontrada.');
    }
    if (promise.expiresAt.getTime() <= Date.now()) {
      const expired = await this.promises.expire(
        promise._id as Types.ObjectId,
        session,
      );
      if (expired) await this.publish('delivery.promise.expired', expired, session);
      throw new ConflictException(
        'A cotação de entrega expirou. Refaça o cálculo do frete.',
      );
    }
    if (promise.method !== order.method) {
      throw new ConflictException('A cotação não corresponde à forma de entrega.');
    }
    if (promise.date !== order.date) {
      throw new ConflictException('A cotação não corresponde à data escolhida.');
    }
    if ((promise.window ?? null) !== (order.window ?? null)) {
      throw new ConflictException('A cotação não corresponde à janela escolhida.');
    }

    const accepted = await this.promises.accept(
      promise._id as Types.ObjectId,
      order.orderId,
      session,
    );
    if (!accepted) {
      throw new ConflictException('Esta cotação de entrega já foi utilizada.');
    }
    await this.publish('delivery.promise.accepted', accepted, session);
    return this.snapshotOf(accepted);
  }

  /** Leitura da cotação para compor o preço antes de abrir a transação. */
  async load(promiseId: string): Promise<DeliveryPromiseDocument> {
    const promise = await this.promises.findById(promiseId);
    if (!promise) {
      throw new BadRequestException('Cotação de entrega não encontrada.');
    }
    if (promise.state !== 'quoted') {
      throw new ConflictException('Esta cotação de entrega já foi utilizada.');
    }
    if (promise.expiresAt.getTime() <= Date.now()) {
      throw new ConflictException(
        'A cotação de entrega expirou. Refaça o cálculo do frete.',
      );
    }
    return promise;
  }

  snapshotOf(promise: DeliveryPromiseDocument): PromiseSnapshot {
    return {
      promiseVersion: 'delivery-promise/v1',
      promiseId: String(promise._id),
      method: promise.method,
      zoneId: promise.zoneId ? String(promise.zoneId) : null,
      zoneName: promise.zoneName,
      fee: promise.fee,
      date: promise.date,
      window: promise.window,
      quotedAt: (promise as { createdAt?: Date }).createdAt ?? new Date(),
    };
  }

  private async resolveFee(
    input: QuotePromiseInput,
    reasons: PromiseReason[],
  ): Promise<{ fee: number; zoneId: Types.ObjectId | null; zoneName: string }> {
    if (input.method === 'retirada') {
      reasons.push('pickup_no_fee');
      return { fee: 0, zoneId: null, zoneName: '' };
    }
    if (!input.zipCode) {
      throw new BadRequestException('Informe o CEP para calcular a entrega.');
    }
    const zone = await this.zones.findByZip(input.zipCode);
    if (zone) {
      reasons.push('zone_matched');
      return {
        fee: zone.fee,
        zoneId: zone._id as Types.ObjectId,
        zoneName: zone.name,
      };
    }
    reasons.push('zone_default_fee');
    return {
      fee: await this.settings.getDeliveryFee(),
      zoneId: null,
      zoneName: '',
    };
  }

  private async resolveAvailability(
    input: QuotePromiseInput,
    reasons: PromiseReason[],
  ): Promise<{ available: boolean; window: DeliveryWindow | null }> {
    if (input.method === 'retirada' || !input.window) {
      return { available: true, window: input.window ?? null };
    }
    const windows = await this.capacity.availability(input.date, input.zipCode);
    const target = windows.find((entry) => entry.window === input.window);
    if (!target) return { available: true, window: input.window };

    if (target.blocked) {
      reasons.push('date_blocked');
      return { available: false, window: input.window };
    }
    if (target.closed) {
      reasons.push('window_closed');
      return { available: false, window: input.window };
    }
    if (target.capacity === null) {
      reasons.push('capacity_unlimited');
      return { available: true, window: input.window };
    }
    if ((target.available ?? 0) <= 0) {
      reasons.push('capacity_full');
      return { available: false, window: input.window };
    }
    reasons.push('capacity_limited');
    return { available: true, window: input.window };
  }

  private async publish(
    type:
      | 'delivery.promise.quoted'
      | 'delivery.promise.accepted'
      | 'delivery.promise.expired',
    promise: DeliveryPromiseDocument,
    session?: ClientSession,
  ): Promise<void> {
    await this.outbox.enqueue(
      {
        type,
        aggregateId: String(promise._id),
        deduplicationKey: `${type}:${String(promise._id)}`,
        payload: {
          promiseId: String(promise._id),
          method: promise.method,
          zoneId: promise.zoneId ? String(promise.zoneId) : null,
          fee: promise.fee,
          date: promise.date,
          window: promise.window,
          available: promise.available,
          reasons: promise.reasons,
          orderId: promise.acceptedOrderId,
        },
      },
      session,
    );
  }
}
