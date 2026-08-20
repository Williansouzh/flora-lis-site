import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  InventoryItem,
  InventoryItemDocument,
} from '../inventory/schemas/inventory-item.schema';
import {
  Settings,
  SettingsDocument,
  type InventorySource,
} from '../settings/schemas/settings.schema';
import {
  StockBalance,
  StockBalanceDocument,
} from '../stock/schemas/stock-balance.schema';

/** Vínculo produto → item de inventário criado pelo backfill (incremento 009). */
const LEGACY_PRODUCT_PREFIX = 'legacy-product:';

export interface Availability {
  onHand: number;
  reserved: number;
  available: number;
  /** De onde veio o número: a projeção ou o campo legado. */
  source: InventorySource;
}

interface WithStock {
  id?: unknown;
  stock?: unknown;
}

/**
 * Anexa a disponibilidade ao produto lido (D-012).
 *
 * Enquanto a loja está no campo legado — o padrão de todas —, a
 * disponibilidade é **derivada dele, sem consulta nenhuma**: o cutover não
 * pode custar uma query a mais por produto para lojas que sequer trocaram.
 * Quando a projeção manda, os saldos da página são lidos em duas consultas
 * (itens e saldos), nunca uma por produto.
 */
@Injectable()
export class ProductAvailabilityService {
  constructor(
    // Modelos lidos direto: `SettingsModule` importa `ProductsModule` (para o
    // arranjo do dia), então importar o módulo aqui fecharia um ciclo.
    @InjectModel(Settings.name)
    private readonly settings: Model<SettingsDocument>,
    @InjectModel(InventoryItem.name)
    private readonly items: Model<InventoryItemDocument>,
    @InjectModel(StockBalance.name)
    private readonly balances: Model<StockBalanceDocument>,
  ) {}

  /** Anexa `availability` a cada produto da página. */
  async decorate<T extends WithStock>(
    products: T[],
  ): Promise<(T & { availability: Availability })[]> {
    if (products.length === 0) return [];
    const source = await this.currentSource();
    if (source === 'product') {
      return products.map((product) => ({
        ...product,
        availability: legacyAvailability(product),
      }));
    }

    const projected = await this.projectedByProduct(
      products.map((product) => String(product.id ?? '')),
    );
    return products.map((product) => ({
      ...product,
      availability:
        projected.get(String(product.id ?? '')) ?? legacyAvailability(product),
    }));
  }

  async decorateOne<T extends WithStock>(
    product: T,
  ): Promise<T & { availability: Availability }> {
    const [decorated] = await this.decorate([product]);
    return decorated;
  }

  private async currentSource(): Promise<InventorySource> {
    const settings = await this.settings
      .findOne()
      .select('inventorySourceOfTruth')
      .lean()
      .exec();
    return settings?.inventorySourceOfTruth ?? 'product';
  }

  /** Saldo projetado de cada produto da página, em duas consultas. */
  private async projectedByProduct(
    productIds: string[],
  ): Promise<Map<string, Availability>> {
    const sourceKeys = productIds
      .filter((id) => Types.ObjectId.isValid(id))
      .map((id) => `${LEGACY_PRODUCT_PREFIX}${id}`);
    if (sourceKeys.length === 0) return new Map();

    const items = await this.items
      .find({ sourceKey: { $in: sourceKeys } })
      .select('+sourceKey')
      .lean()
      .exec();
    if (items.length === 0) return new Map();

    const productByItem = new Map<string, string>();
    for (const item of items) {
      const sourceKey = (item as { sourceKey?: string }).sourceKey ?? '';
      if (!sourceKey.startsWith(LEGACY_PRODUCT_PREFIX)) continue;
      productByItem.set(
        String(item._id),
        sourceKey.slice(LEGACY_PRODUCT_PREFIX.length),
      );
    }

    const balances = await this.balances
      .find({ inventoryItemId: { $in: [...productByItem.keys()].map((id) => new Types.ObjectId(id)) } })
      .lean()
      .exec();

    /*
     * Um produto pode ter saldo em mais de um local: o disponível da vitrine
     * é a soma deles, porque a loja vende do que tem, não de um depósito.
     */
    const result = new Map<string, Availability>();
    for (const balance of balances) {
      const productId = productByItem.get(String(balance.inventoryItemId));
      if (!productId) continue;
      const current = result.get(productId) ?? {
        onHand: 0,
        reserved: 0,
        available: 0,
        source: 'balance' as const,
      };
      result.set(productId, {
        onHand: current.onHand + balance.onHand,
        reserved: current.reserved + balance.reserved,
        available: current.available + balance.available,
        source: 'balance',
      });
    }
    return result;
  }
}

function legacyAvailability(product: WithStock): Availability {
  const stock = typeof product.stock === 'number' ? product.stock : 0;
  return { onHand: stock, reserved: 0, available: stock, source: 'product' };
}
