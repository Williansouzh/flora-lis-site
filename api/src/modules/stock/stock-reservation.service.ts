import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ClientSession, Types } from 'mongoose';
import type { AuthenticatedUser } from 'src/common/roles';
import { runWithTenant, tenantStoreOf } from 'src/common/tenant-context';
import { OperationalMetricsService } from '../observability/operational-metrics.service';
import { OutboxRepository } from '../outbox/outbox.repository';
import { TenantsService } from '../tenants/tenants.service';
import {
  StockReservationDocument,
  ReservationState,
} from './schemas/stock-reservation.schema';
import { StockBalanceService, type StockTarget } from './stock-balance.service';
import { StockBalancesRepository } from './stock-balances.repository';
import { StockReservationsRepository } from './stock-reservations.repository';

/**
 * Prazo do hold criado pela venda. O caminho normal libera em segundos (a
 * saída é registrada logo em seguida); o prazo existe para o caminho anormal,
 * em que o fluxo morre no meio e o saldo ficaria preso.
 */
const ORDER_RESERVATION_TTL_MS = 2 * 60 * 60_000;
/** Montagem separa material com dias de antecedência: o prazo é maior. */
const ASSEMBLY_RESERVATION_TTL_MS = 7 * 24 * 60 * 60_000;
const CAS_ATTEMPTS = 3;
const EXPIRY_BATCH = 100;

export interface OrderReservationInput {
  orderId: string;
  /** Posição do item no pedido: compõe a chave do comando. */
  index: number;
  productId: string;
  productName: string;
  quantity: number;
  /** `Product.stock` DEPOIS do débito do pedido — âncora do saldo inicial. */
  resultingStock: number;
}

/**
 * Reservas de estoque (D-013).
 *
 * O saldo disponível passa a descontar o que já foi vendido mas ainda não
 * virou saída no ledger. Como `Product.stock` continua sendo a verdade da
 * disponibilidade até o incremento 028, uma falha aqui NÃO derruba a venda:
 * ela vira divergência contável, exatamente como no restante da projection.
 */
@Injectable()
export class StockReservationService {
  private readonly logger = new Logger(StockReservationService.name);
  private expiring = false;

  constructor(
    private readonly reservations: StockReservationsRepository,
    private readonly balances: StockBalancesRepository,
    private readonly balanceService: StockBalanceService,
    private readonly outbox: OutboxRepository,
    private readonly tenants: TenantsService,
    private readonly metrics: OperationalMetricsService,
  ) {}

  /** Segura o saldo de um item do pedido. */
  async reserveForOrder(
    input: OrderReservationInput,
    session?: ClientSession,
  ): Promise<StockReservationDocument | null> {
    try {
      const target = await this.balanceService.resolveTarget(
        input.productId,
        input.productName,
        session,
      );
      if (!target) return null;

      /*
       * Produto que nunca se moveu ainda não tem saldo projetado, e o pedido
       * é justamente a primeira operação. Semear aqui evita que toda primeira
       * venda de produto novo nasça sem cobertura.
       */
      await this.balanceService.ensureOpeningBalance(
        target,
        {
          productId: input.productId,
          productName: input.productName,
          openingOnHand: input.resultingStock + input.quantity,
        },
        new Date(),
        session,
      );

      const { reservation, created } = await this.reservations.create(
        {
          inventoryItemId: target.inventoryItemId,
          locationId: target.locationId,
          ownerType: 'order',
          ownerId: input.orderId,
          productId: new Types.ObjectId(input.productId),
          quantity: input.quantity,
          idempotencyKey: this.orderKey(input.orderId, input.index),
          expiresAt: new Date(Date.now() + ORDER_RESERVATION_TTL_MS),
          reason: '',
        },
        session,
      );
      if (!created) return reservation;

      const held = await this.retry((version) =>
        this.balances.hold(
          target.inventoryItemId,
          target.locationId,
          input.quantity,
          version,
          session,
        ),
        target,
        session,
      );
      if (!held) {
        // Saldo projetado não cobre: a venda segue (Product.stock decidiu),
        // e a reserva morre já liberada para não segurar o que não existe.
        await this.reservations.settle(
          reservation._id as Types.ObjectId,
          'released',
          'saldo projetado insuficiente',
          session,
        );
        this.divergence(
          `reserva do pedido ${input.orderId} não coube no saldo projetado.`,
        );
        return null;
      }

      await this.publish(reservation, 'created', session);
      return reservation;
    } catch (err) {
      this.writeFailed('reserva', err);
      return null;
    }
  }

  /**
   * Segura material para um job de montagem. Diferente da venda, aqui o item
   * de estoque já é conhecido — a receita diz qual insumo, não qual produto.
   */
  async reserveForAssembly(input: {
    jobId: string;
    inventoryItemId: Types.ObjectId;
    quantity: number;
    idempotencyKey: string;
  }): Promise<StockReservationDocument | null> {
    try {
      const location = await this.balanceService.defaultLocationId();
      const target: StockTarget = {
        inventoryItemId: input.inventoryItemId,
        locationId: location,
      };
      const quantity = Math.ceil(input.quantity);

      const { reservation, created } = await this.reservations.create({
        inventoryItemId: target.inventoryItemId,
        locationId: target.locationId,
        ownerType: 'assembly',
        ownerId: input.jobId,
        productId: null,
        quantity,
        idempotencyKey: input.idempotencyKey,
        expiresAt: new Date(Date.now() + ASSEMBLY_RESERVATION_TTL_MS),
        reason: '',
      });
      if (!created) return reservation;

      const held = await this.retry((version) =>
        this.balances.hold(
          target.inventoryItemId,
          target.locationId,
          quantity,
          version,
        ),
        target,
      );
      if (!held) {
        await this.reservations.settle(
          reservation._id as Types.ObjectId,
          'released',
          'saldo projetado insuficiente',
        );
        this.divergence(
          `material do job ${input.jobId} não coube no saldo projetado.`,
        );
        return null;
      }
      await this.publish(reservation, 'created');
      return reservation;
    } catch (err) {
      this.writeFailed('reserva de montagem', err);
      return null;
    }
  }

  /**
   * Consome uma reserva conhecida (montagem). Igual ao consumo da venda: o
   * saldo sai de `reserved` e de `onHand` no mesmo compare-and-swap.
   */
  async commitReservation(
    reservationId: Types.ObjectId,
    movementId: string,
    session?: ClientSession,
  ): Promise<boolean> {
    try {
      const reservation = await this.reservations.findById(
        String(reservationId),
      );
      if (!reservation || reservation.state !== 'held') return false;

      const target = this.targetOf(reservation);
      const committed = await this.retry((version) =>
        this.balances.commitHold(
          target.inventoryItemId,
          target.locationId,
          reservation.quantity,
          version,
          new Date(),
          session,
        ),
        target,
        session,
      );
      if (!committed) {
        this.divergence(
          `reserva ${String(reservation._id)} não pôde ser consumida no saldo.`,
        );
        return false;
      }
      const settled = await this.reservations.settle(
        reservation._id as Types.ObjectId,
        'committed',
        '',
        session,
      );
      if (settled) await this.publish(settled, 'committed', session);
      await this.balanceService.publishChanged(
        target,
        committed,
        {
          productId: '',
          movementId,
          delta: -reservation.quantity,
        },
        session,
      );
      return true;
    } catch (err) {
      this.writeFailed('consumo de reserva de montagem', err);
      return false;
    }
  }

  /** Libera as reservas de um dono (job cancelado, por exemplo). */
  async releaseForOwner(
    ownerType: 'assembly' | 'manual',
    ownerId: string,
  ): Promise<void> {
    const held = await this.reservations.findHeldByOwner(ownerType, ownerId);
    for (const reservation of held) {
      await this.settleAndRelease(reservation, 'released', 'dono encerrado');
    }
  }

  /**
   * A saída foi registrada: a reserva vira consumo. Devolve `true` quando o
   * saldo já foi ajustado aqui — nesse caso o movimento NÃO deve aplicar o
   * delta de novo.
   */
  async commitForOrder(
    orderId: string,
    index: number,
    movementId: string,
    occurredAt: Date,
    session?: ClientSession,
  ): Promise<boolean> {
    try {
      const reservation = await this.reservations.findByKey(
        this.orderKey(orderId, index),
        session,
      );
      if (!reservation || reservation.state !== 'held') return false;

      const target = this.targetOf(reservation);
      const committed = await this.retry((version) =>
        this.balances.commitHold(
          target.inventoryItemId,
          target.locationId,
          reservation.quantity,
          version,
          occurredAt,
          session,
        ),
        target,
        session,
      );
      if (!committed) {
        this.divergence(
          `reserva ${String(reservation._id)} não pôde ser consumida no saldo.`,
        );
        return false;
      }

      const settled = await this.reservations.settle(
        reservation._id as Types.ObjectId,
        'committed',
        '',
        session,
      );
      if (settled) await this.publish(settled, 'committed', session);
      await this.balanceService.publishChanged(
        target,
        committed,
        {
          productId: reservation.productId ? String(reservation.productId) : '',
          movementId,
          delta: -reservation.quantity,
        },
        session,
      );
      return true;
    } catch (err) {
      this.writeFailed('consumo de reserva', err);
      return false;
    }
  }

  /** Pedido cancelado antes da saída: o saldo volta a ficar disponível. */
  async releaseForOrder(
    orderId: string,
    index: number,
    session?: ClientSession,
  ): Promise<void> {
    try {
      const reservation = await this.reservations.findByKey(
        this.orderKey(orderId, index),
        session,
      );
      if (!reservation || reservation.state !== 'held') return;
      await this.settleAndRelease(reservation, 'released', 'pedido cancelado', session);
    } catch (err) {
      this.writeFailed('liberação de reserva', err);
    }
  }

  /** Reservas vencidas devolvem saldo, loja por loja. */
  @Cron('*/5 * * * *')
  async expireDueReservations(): Promise<void> {
    if (this.expiring) return;
    this.expiring = true;
    try {
      const tenants = await this.tenants.listActive();
      for (const tenant of tenants) {
        try {
          await runWithTenant(tenantStoreOf(tenant), () => this.expireDue());
        } catch (err) {
          this.logger.error(
            `Expiração de reservas da loja ${tenant.slug}: ${this.message(err)}`,
          );
        }
      }
    } finally {
      this.expiring = false;
    }
  }

  /** Público para acionamento operacional e testes. */
  async expireDue(limit = EXPIRY_BATCH): Promise<number> {
    const due = await this.reservations.findExpired(new Date(), limit);
    let expired = 0;
    for (const reservation of due) {
      const released = await this.settleAndRelease(
        reservation,
        'expired',
        'prazo da reserva vencido',
      );
      if (released) expired += 1;
    }
    if (expired > 0) this.metrics.stockReservationExpired(expired);
    return expired;
  }

  listHeld(): Promise<StockReservationDocument[]> {
    return this.reservations.listHeld();
  }

  /** Liberação manual pelo suporte. */
  async releaseById(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<StockReservationDocument> {
    const reservation = await this.reservations.findById(id);
    if (!reservation) throw new NotFoundException('Reserva não encontrada.');
    const released = await this.settleAndRelease(
      reservation,
      'released',
      `liberada por ${actor.role}`,
    );
    if (!released) throw new NotFoundException('Reserva já encerrada.');
    return released;
  }

  private async settleAndRelease(
    reservation: StockReservationDocument,
    state: 'released' | 'expired',
    reason: string,
    session?: ClientSession,
  ): Promise<StockReservationDocument | null> {
    const settled = await this.reservations.settle(
      reservation._id as Types.ObjectId,
      state,
      reason,
      session,
    );
    // Quem perdeu a corrida do estado não devolve saldo duas vezes.
    if (!settled) return null;

    const target = this.targetOf(reservation);
    const released = await this.retry((version) =>
      this.balances.releaseHold(
        target.inventoryItemId,
        target.locationId,
        reservation.quantity,
        version,
        session,
      ),
      target,
      session,
    );
    if (!released) {
      this.divergence(
        `reserva ${String(reservation._id)} encerrada sem devolver saldo.`,
      );
    }
    await this.publish(settled, state, session);
    return settled;
  }

  /** CAS com releitura: concorrência no saldo não perde a operação. */
  private async retry<T>(
    operation: (version: number) => Promise<T | null>,
    target: StockTarget,
    session?: ClientSession,
  ): Promise<T | null> {
    for (let attempt = 0; attempt < CAS_ATTEMPTS; attempt += 1) {
      const current = await this.balances.ensure(
        target.inventoryItemId,
        target.locationId,
        session,
      );
      const result = await operation(current.version);
      if (result) return result;
    }
    return null;
  }

  private targetOf(reservation: StockReservationDocument): StockTarget {
    return {
      inventoryItemId: reservation.inventoryItemId,
      locationId: reservation.locationId,
    };
  }

  private orderKey(orderId: string, index: number): string {
    return `order:${orderId}:reservation:${index}`;
  }

  private async publish(
    reservation: StockReservationDocument,
    state: Exclude<ReservationState, 'held'> | 'created',
    session?: ClientSession,
  ): Promise<void> {
    await this.outbox.enqueue(
      {
        type: `inventory.reservation.${state}` as
          | 'inventory.reservation.created'
          | 'inventory.reservation.committed'
          | 'inventory.reservation.released'
          | 'inventory.reservation.expired',
        aggregateId: String(reservation._id),
        deduplicationKey: `inventory.reservation.${state}:${String(reservation._id)}`,
        payload: {
          reservationId: String(reservation._id),
          inventoryItemId: String(reservation.inventoryItemId),
          locationId: String(reservation.locationId),
          ownerType: reservation.ownerType,
          ownerId: reservation.ownerId,
          quantity: reservation.quantity,
          state: state === 'created' ? 'held' : state,
        },
      },
      session,
    );
  }

  private divergence(message: string): void {
    this.metrics.stockBalanceDivergenceDetected();
    this.logger.error(`Reserva divergente: ${message}`);
  }

  private writeFailed(operation: string, err: unknown): void {
    this.metrics.stockBalanceWriteFailed();
    this.logger.error(`Projection de ${operation}: ${this.message(err)}`);
  }

  private message(err: unknown): string {
    return err instanceof Error ? err.message : 'erro desconhecido';
  }
}
