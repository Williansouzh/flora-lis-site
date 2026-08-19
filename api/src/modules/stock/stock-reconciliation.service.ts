import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Types } from 'mongoose';
import type { AuthenticatedUser } from 'src/common/roles';
import { CronLockService } from 'src/common/scheduling/cron-lock.service';
import { runWithTenant, tenantStoreOf } from 'src/common/tenant-context';
import { InventoryItemsRepository } from '../inventory/inventory-items.repository';
import { InventoryItemDocument } from '../inventory/schemas/inventory-item.schema';
import { OperationalMetricsService } from '../observability/operational-metrics.service';
import { OutboxRepository } from '../outbox/outbox.repository';
import { ProductsRepository } from '../products/products.repository';
import { TenantsService } from '../tenants/tenants.service';
import { StockDiscrepancyDocument } from './schemas/stock-discrepancy.schema';
import { StockReconciliationRunDocument } from './schemas/stock-reconciliation-run.schema';
import { StockBalancesRepository } from './stock-balances.repository';
import { StockLocationsRepository } from './stock-locations.repository';
import { StockLotRepository } from './stock-lot.repository';
import {
  DiscrepancyInput,
  StockReconciliationRepository,
} from './stock-reconciliation.repository';
import { StockRepository } from './stock.repository';

/** Itens conferidos por tick. Varredura grande atravessa vários ticks. */
const PAGE_SIZE = 100;
const LEASE_MS = 5 * 60_000;
const LEGACY_PRODUCT_PREFIX = 'legacy-product:';

export interface ReconciliationReport {
  stockReconciliationRun: StockReconciliationRunDocument;
  stockDiscrepancies: StockDiscrepancyDocument[];
}

/**
 * Conferência de estoque (D-011). Compara, registra e alerta — **não corrige**.
 *
 * Corrigir saldo automaticamente seria decidir, sem gente no meio, qual das
 * fontes está certa; e a fonte errada pode ser justamente a que o job usaria
 * como referência. O comando de reparo é decisão de negócio e fica fora deste
 * incremento.
 */
@Injectable()
export class StockReconciliationService {
  private readonly logger = new Logger(StockReconciliationService.name);
  private draining = false;

  constructor(
    private readonly runs: StockReconciliationRepository,
    private readonly items: InventoryItemsRepository,
    private readonly balances: StockBalancesRepository,
    private readonly locations: StockLocationsRepository,
    private readonly movements: StockRepository,
    private readonly lots: StockLotRepository,
    private readonly products: ProductsRepository,
    private readonly outbox: OutboxRepository,
    private readonly tenants: TenantsService,
    private readonly cronLock: CronLockService,
    private readonly metrics: OperationalMetricsService,
  ) {}

  /** Pede uma conferência. Uma run em aberto já cobre o pedido. */
  async request(actor: AuthenticatedUser): Promise<StockReconciliationRunDocument> {
    const open = await this.runs.findOpenRun();
    if (open) return open;
    return this.runs.createRun('user', actor.sub);
  }

  async report(id: string): Promise<ReconciliationReport> {
    const run = await this.runs.findRun(id);
    if (!run) throw new NotFoundException('Conferência não encontrada.');
    return {
      stockReconciliationRun: run,
      stockDiscrepancies: await this.runs.listDiscrepancies(id),
    };
  }

  listRuns(): Promise<StockReconciliationRunDocument[]> {
    return this.runs.listRuns();
  }

  /** Drena as conferências pendentes de todas as lojas, um lote por vez. */
  @Cron('*/2 * * * *')
  async drainPendingRuns(): Promise<void> {
    if (this.draining) return;
    this.draining = true;
    try {
      const tenants = await this.tenants.listActive();
      for (const tenant of tenants) {
        try {
          await runWithTenant(tenantStoreOf(tenant), () => this.processNext());
        } catch (err) {
          this.logger.error(
            `Conferência de estoque da loja ${tenant.slug}: ${this.safeError(err)}`,
          );
        }
      }
    } finally {
      this.draining = false;
    }
  }

  /**
   * Agenda a conferência diária. Usa lock global porque enfileirar em duas
   * réplicas criaria duas varreduras iguais no mesmo dia.
   */
  @Cron('0 4 * * *')
  async scheduleDailyRuns(): Promise<void> {
    await this.cronLock.run('stock-reconciliation-daily', 10 * 60_000, async () => {
      const tenants = await this.tenants.listActive();
      for (const tenant of tenants) {
        await runWithTenant(tenantStoreOf(tenant), async () => {
          const open = await this.runs.findOpenRun();
          if (open) return;
          await this.runs.createRun('schedule', '');
        });
      }
    });
  }

  /** Público para acionamento operacional e testes. */
  async processNext(pageSize = PAGE_SIZE): Promise<void> {
    const run = await this.runs.claimRun(new Date(Date.now() + LEASE_MS));
    if (!run) return;

    try {
      const page = await this.items.findPageAfter(run.cursor, pageSize);
      if (page.length === 0) {
        const finished = await this.runs.finishRun(run.id, 0, 0);
        if (finished) await this.publishCompleted(finished);
        return;
      }

      const locationId = (await this.locations.ensureDefault())
        ._id as Types.ObjectId;
      let found = 0;
      for (const item of page) {
        const discrepancies = await this.compare(item, locationId, run.id);
        if (discrepancies.length === 0) continue;
        await this.runs.recordDiscrepancies(discrepancies);
        await this.publishDetected(run, item, discrepancies);
        found += discrepancies.length;
      }
      if (found > 0) this.metrics.stockReconciliationDiscrepancyFound(found);

      const cursor = String(page[page.length - 1]._id);
      if (page.length < pageSize) {
        const finished = await this.runs.finishRun(run.id, page.length, found);
        if (finished) await this.publishCompleted(finished);
        return;
      }
      await this.runs.saveProgress(run.id, cursor, page.length, found);
    } catch (err) {
      const message = this.safeError(err);
      await this.runs.failRun(run.id, message);
      this.logger.error(`Conferência ${run.id} falhou: ${message}`);
    }
  }

  /**
   * Compara a projection com o ledger, com o saldo legado e com os lotes.
   * Leitura pura: nada aqui escreve saldo.
   */
  private async compare(
    item: InventoryItemDocument,
    locationId: Types.ObjectId,
    runId: string,
  ): Promise<DiscrepancyInput[]> {
    const inventoryItemId = item._id as Types.ObjectId;
    const balance = await this.balances.findOne(inventoryItemId, locationId);
    const onHand = balance?.onHand ?? 0;
    const found: DiscrepancyInput[] = [];
    const productId = this.productIdOf(item);

    const base = {
      runId: new Types.ObjectId(runId),
      inventoryItemId,
      locationId,
      productId,
      actual: onHand,
    };

    const ledger = await this.movements.sumDeltas(inventoryItemId, locationId);
    if (ledger !== onHand) {
      found.push({ ...base, kind: 'ledger', expected: ledger, delta: onHand - ledger });
    }

    if (!productId) return found;

    const product = await this.products.findById(String(productId));
    if (product && product.stock !== onHand) {
      found.push({
        ...base,
        kind: 'legacy_stock',
        expected: product.stock,
        delta: onHand - product.stock,
      });
    }

    const lots = await this.lots.totalsByProduct(productId);
    // Produto que nunca teve lote não é divergência de lote: é ausência dele.
    if (lots.received > 0 && lots.available !== onHand) {
      found.push({
        ...base,
        kind: 'lots',
        expected: lots.available,
        delta: onHand - lots.available,
      });
    }
    return found;
  }

  private productIdOf(item: InventoryItemDocument): Types.ObjectId | null {
    const sourceKey = item.sourceKey ?? '';
    if (!sourceKey.startsWith(LEGACY_PRODUCT_PREFIX)) return null;
    const raw = sourceKey.slice(LEGACY_PRODUCT_PREFIX.length);
    return Types.ObjectId.isValid(raw) ? new Types.ObjectId(raw) : null;
  }

  private async publishDetected(
    run: StockReconciliationRunDocument,
    item: InventoryItemDocument,
    discrepancies: DiscrepancyInput[],
  ): Promise<void> {
    await this.outbox.enqueue({
      type: 'inventory.discrepancy.detected',
      aggregateId: String(item._id),
      deduplicationKey: `inventory.discrepancy.detected:${run.id}:${String(item._id)}`,
      payload: {
        runId: run.id,
        inventoryItemId: String(item._id),
        locationId: String(discrepancies[0].locationId),
        differences: discrepancies.map((entry) => ({
          kind: entry.kind,
          expected: entry.expected,
          actual: entry.actual,
          delta: entry.delta,
        })),
      },
    });
  }

  private async publishCompleted(
    run: StockReconciliationRunDocument,
  ): Promise<void> {
    await this.outbox.enqueue({
      type: 'inventory.reconciliation.completed',
      aggregateId: run.id,
      deduplicationKey: `inventory.reconciliation.completed:${run.id}`,
      payload: {
        runId: run.id,
        trigger: run.trigger,
        itemsChecked: run.itemsChecked,
        discrepanciesFound: run.discrepanciesFound,
      },
    });
  }

  private safeError(err: unknown): string {
    const message = err instanceof Error ? err.message : 'Erro desconhecido.';
    return message.slice(0, 500);
  }
}
