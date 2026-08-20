import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ClientSession, Types } from 'mongoose';
import { OperationalMetricsService } from '../observability/operational-metrics.service';
import { OutboxRepository } from '../outbox/outbox.repository';
import { InventoryItemsRepository } from '../inventory/inventory-items.repository';
import { InventoryItemDocument } from '../inventory/schemas/inventory-item.schema';
import { StockBalanceDocument } from './schemas/stock-balance.schema';
import { StockBalancesRepository } from './stock-balances.repository';
import { StockLocationsRepository } from './stock-locations.repository';
import { StockLotRepository } from './stock-lot.repository';
import { StockRepository } from './stock.repository';

/** Tentativas de CAS antes de desistir e registrar divergência. */
const CAS_ATTEMPTS = 3;

/** Endereço da projection: qual item, em qual local. */
export interface StockTarget {
  inventoryItemId: Types.ObjectId;
  locationId: Types.ObjectId;
}

export interface ProductStockDelta {
  productId: string;
  productName: string;
  /** Positivo entra, negativo sai. */
  delta: number;
  /** Movimento que originou o delta; entra no evento e na deduplicação. */
  movementId: string;
  /** `Product.stock` DEPOIS do movimento — âncora do saldo de abertura. */
  resultingStock: number;
  occurredAt?: Date;
}

export interface StockBalanceDiagnosis {
  stockBalance: StockBalanceDocument;
  /** Saldo que a soma dos movimentos sustenta. */
  ledgerOnHand: number;
  divergence: number;
}

/**
 * Projection de saldo por item/local (D-011).
 *
 * Escreve em paralelo ao `Product.stock`, que continua sendo a verdade da
 * disponibilidade até o incremento 028. Por isso toda falha aqui é contida:
 * a venda não pode ser recusada porque a projection não conseguiu somar. O
 * preço dessa escolha é divergência — e divergência é medida, não ignorada.
 */
@Injectable()
export class StockBalanceService {
  private readonly logger = new Logger(StockBalanceService.name);

  constructor(
    private readonly balances: StockBalancesRepository,
    private readonly locations: StockLocationsRepository,
    private readonly items: InventoryItemsRepository,
    private readonly movements: StockRepository,
    private readonly lots: StockLotRepository,
    private readonly outbox: OutboxRepository,
    private readonly metrics: OperationalMetricsService,
  ) {}

  /**
   * Descobre item e local do produto ANTES do movimento, para que o próprio
   * movimento carregue a referência — sem ela o ledger não reconstrói saldo
   * nenhum. Falha aqui é contida: o movimento nasce sem referência e a
   * divergência fica contável.
   */
  async resolveTarget(
    productId: string,
    productName: string,
    session?: ClientSession,
  ): Promise<StockTarget | null> {
    try {
      const item = await this.itemForProduct(productId, productName, session);
      const location = await this.locations.ensureDefault(session);
      return {
        inventoryItemId: item._id as Types.ObjectId,
        locationId: location._id as Types.ObjectId,
      };
    } catch (err) {
      this.writeFailed(productName, err);
      return null;
    }
  }

  /**
   * Aplica o delta do movimento no saldo. Devolve o saldo novo ou `null`
   * quando não foi possível projetar — nunca lança para o chamador.
   */
  async applyMovement(
    target: StockTarget | null,
    input: ProductStockDelta,
    session?: ClientSession,
  ): Promise<StockBalanceDocument | null> {
    if (!target) return null;
    try {
      const occurredAt = input.occurredAt ?? new Date();
      await this.ensureOpeningBalance(
        target,
        {
          productId: input.productId,
          productName: input.productName,
          // Estoque de antes deste movimento.
          openingOnHand: input.resultingStock - input.delta,
        },
        occurredAt,
        session,
      );
      const balance = await this.applyDelta(
        target.inventoryItemId,
        target.locationId,
        input.delta,
        occurredAt,
        session,
      );
      if (!balance) {
        this.divergence(
          `saldo de ${input.productName} não aceitou delta ${input.delta}.`,
        );
        return null;
      }

      await this.publishChanged(target, balance, input, session);
      return balance;
    } catch (err) {
      this.writeFailed(input.productName, err);
      return null;
    }
  }

  /**
   * Evento de saldo. Público porque a reserva também move `onHand` — e um
   * consumidor que acompanha saldo não pode depender de qual caminho interno
   * fez a escrita.
   */
  async publishChanged(
    target: StockTarget,
    balance: StockBalanceDocument,
    input: Pick<ProductStockDelta, 'productId' | 'movementId' | 'delta'>,
    session?: ClientSession,
  ): Promise<void> {
    await this.outbox.enqueue(
      {
        type: 'inventory.balance.changed',
        aggregateId: String(balance._id),
        deduplicationKey: `inventory.balance.changed:${input.movementId}`,
        payload: {
          inventoryItemId: String(target.inventoryItemId),
          locationId: String(target.locationId),
          productId: input.productId,
          movementId: input.movementId,
          delta: input.delta,
          onHand: balance.onHand,
          reserved: balance.reserved,
          available: balance.available,
          version: balance.version,
        },
      },
      session,
    );
  }

  /**
   * Item de inventário do produto. O backfill usou `legacy-product:{id}`;
   * produto criado depois materializa o item na primeira movimentação, para a
   * projection não nascer incompleta.
   */
  async itemForProduct(
    productId: string,
    productName: string,
    session?: ClientSession,
  ): Promise<InventoryItemDocument> {
    const sourceKey = `legacy-product:${productId}`;
    const existing = await this.items.findBySourceKey(sourceKey, session);
    if (existing) return existing;

    try {
      return await this.items.create(
        {
          code: `FG-${productId.toUpperCase()}`,
          name: productName || `Produto ${productId}`,
          type: 'finished_good',
          unit: 'unit',
          lotTracked: true,
          defaultShelfLifeDays: null,
          isActive: true,
          sourceKey,
        },
        session,
      );
    } catch (err) {
      if ((err as { code?: number }).code !== 11000) throw err;
      const raced = await this.items.findBySourceKey(sourceKey, session);
      if (!raced) throw err;
      return raced;
    }
  }

  /**
   * Oferta de um item para uma data: o que está livre no saldo e o que os
   * lotes ainda conseguem entregar sem vencer antes. A disponibilidade real é
   * o MENOR dos dois — saldo sem lote válido não entrega nada.
   */
  async supplyFor(
    inventoryItemId: Types.ObjectId,
    targetDate: Date,
  ): Promise<{ available: number; usable: number }> {
    const location = await this.locations.ensureDefault();
    const locationId = location._id as Types.ObjectId;
    const [balance, usable] = await Promise.all([
      this.balances.findOne(inventoryItemId, locationId),
      this.lots.sumUsableByItem(inventoryItemId, locationId, targetDate),
    ]);
    return { available: Math.max(0, balance?.available ?? 0), usable };
  }

  /** Local padrão da loja, materializado se ainda não existir. */
  async defaultLocationId(): Promise<Types.ObjectId> {
    const location = await this.locations.ensureDefault();
    return location._id as Types.ObjectId;
  }

  /** Saldo atual e o que o ledger sustenta — leitura de diagnóstico. */
  async diagnose(inventoryItemId: string): Promise<StockBalanceDiagnosis> {
    const item = await this.items.findById(inventoryItemId);
    if (!item) throw new NotFoundException('Item de inventário não encontrado.');

    const location = await this.locations.ensureDefault();
    const balance = await this.balances.ensure(
      item._id as Types.ObjectId,
      location._id as Types.ObjectId,
    );
    const ledgerOnHand = await this.movements.sumDeltas(
      item._id as Types.ObjectId,
      location._id as Types.ObjectId,
    );
    return {
      stockBalance: balance,
      ledgerOnHand,
      divergence: balance.onHand - ledgerOnHand,
    };
  }

  /**
   * Reconstrói o saldo a partir dos movimentos. É o comando que prova que a
   * projection é descartável: nenhum fato vive só nela.
   */
  async rebuildFromLedger(
    inventoryItemId: Types.ObjectId,
    locationId: Types.ObjectId,
    session?: ClientSession,
  ): Promise<StockBalanceDocument | null> {
    await this.balances.ensure(inventoryItemId, locationId, session);
    const onHand = await this.movements.sumDeltas(
      inventoryItemId,
      locationId,
      session,
    );
    if (onHand < 0) {
      this.divergence(
        `ledger do item ${String(inventoryItemId)} soma ${onHand}; rebuild recusado.`,
      );
      return null;
    }
    return this.balances.rebuild(inventoryItemId, locationId, onHand, session);
  }

  /**
   * Produto criado depois do backfill chega aqui com saldo zero e um estoque
   * que ninguém movimentou. O saldo de abertura vira FATO no ledger, com a
   * mesma chave determinística da migration — a projection nunca nasce de um
   * número sem movimento por trás.
   *
   * Público porque a reserva também é a primeira operação possível sobre um
   * produto novo: sem semear ali, todo primeiro pedido nasceria sem saldo.
   */
  async ensureOpeningBalance(
    target: StockTarget,
    input: { productId: string; productName: string; openingOnHand: number },
    occurredAt: Date,
    session?: ClientSession,
  ): Promise<void> {
    const current = await this.balances.ensure(
      target.inventoryItemId,
      target.locationId,
      session,
    );
    if (current.version !== 0 || current.onHand !== 0) return;

    const opening = input.openingOnHand;
    if (!Number.isFinite(opening) || opening <= 0) return;

    try {
      await this.movements.create(
        {
          productId: new Types.ObjectId(input.productId),
          productName: input.productName,
          type: 'opening_balance',
          delta: opening,
          resultingStock: opening,
          note: 'Saldo inicial reconstruído na primeira movimentação.',
          by: 'sistema',
          sourceKey: `opening-balance:${String(target.inventoryItemId)}:${String(
            target.locationId,
          )}`,
          inventoryItemId: target.inventoryItemId,
          locationId: target.locationId,
        },
        session,
      );
    } catch (err) {
      // Outra movimentação já semeou: o índice único da sourceKey decide.
      if ((err as { code?: number }).code !== 11000) throw err;
      return;
    }
    await this.applyDelta(
      target.inventoryItemId,
      target.locationId,
      opening,
      occurredAt,
      session,
    );

    /*
     * O lote de abertura acompanha o saldo de abertura. Sem ele o FEFO não
     * teria de onde tirar a primeira venda de um produto cadastrado com
     * estoque inicial — e a saída nasceria sem cobertura de lote.
     */
    await this.lots.create(
      {
        productId: new Types.ObjectId(input.productId),
        productName: input.productName,
        quantity: opening,
        initialQuantity: opening,
        expiresAt: null,
        cost: null,
        note: 'Lote de abertura: estoque inicial sem recebimento rastreado.',
        by: 'sistema',
        inventoryItemId: target.inventoryItemId,
        locationId: target.locationId,
        isLegacyOpening: true,
      },
      session,
    );
  }

  private async applyDelta(
    inventoryItemId: Types.ObjectId,
    locationId: Types.ObjectId,
    delta: number,
    occurredAt: Date,
    session?: ClientSession,
  ): Promise<StockBalanceDocument | null> {
    for (let attempt = 0; attempt < CAS_ATTEMPTS; attempt += 1) {
      const current = await this.balances.ensure(
        inventoryItemId,
        locationId,
        session,
      );
      const updated = await this.balances.applyDelta(
        inventoryItemId,
        locationId,
        delta,
        current.version,
        occurredAt,
        session,
      );
      if (updated) return updated;
      // Sem saldo suficiente não adianta tentar de novo: é divergência.
      if (delta < 0 && current.onHand < -delta) return null;
    }
    return null;
  }

  private writeFailed(productName: string, err: unknown): void {
    this.metrics.stockBalanceWriteFailed();
    this.logger.error(
      `Projection de saldo de ${productName}: ${
        err instanceof Error ? err.message : 'erro desconhecido'
      }`,
    );
  }

  private divergence(message: string): void {
    this.metrics.stockBalanceDivergenceDetected();
    this.logger.error(`Saldo divergente: ${message}`);
  }
}
