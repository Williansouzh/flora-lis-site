import { Injectable, NotFoundException } from '@nestjs/common';
import { CompositionsRepository } from '../compositions/compositions.repository';
import type { ProductVariant } from '../products/schemas/product.schema';
import type {
  OrderCompositionSnapshot,
  OrderItem,
  OrderItemPricingSnapshot,
} from './schemas/order.schema';

const MAX_COMPOSITION_SNAPSHOT_BYTES = 64 * 1024;

@Injectable()
export class OrderSnapshotService {
  constructor(private readonly compositions: CompositionsRepository) {}

  pricing(
    listUnitPrice: number,
    unitPrice: number,
  ): OrderItemPricingSnapshot {
    return { pricingVersion: 'order-item-price/v1', listUnitPrice, unitPrice };
  }

  async composition(
    variant: ProductVariant | null,
  ): Promise<OrderCompositionSnapshot | null> {
    if (!variant || variant.productionPolicy !== 'composition') return null;
    const composition = await this.compositions.findTemplateByVariantId(
      variant.id,
    );
    if (!composition || composition.status !== 'active') {
      throw new NotFoundException('Composição ativa não encontrada.');
    }
    const publishedVersion = await this.compositions.findVersionById(
      composition.publishedVersionId,
    );
    if (!publishedVersion || publishedVersion.state !== 'published') {
      throw new NotFoundException('A composição ainda não foi publicada.');
    }
    const snapshot: OrderCompositionSnapshot = {
      templateId: composition.id as string,
      versionId: publishedVersion.id as string,
      version: publishedVersion.version,
      lines: publishedVersion.lines.map((line) => ({
        inventoryItemId: String(line.inventoryItemId),
        quantity: line.quantity,
        unit: line.unit,
        expectedWastePercent: line.expectedWastePercent,
        required: line.required,
        flexibleGroup: line.flexibleGroup ?? null,
      })),
    };
    if (Buffer.byteLength(JSON.stringify(snapshot), 'utf8') > MAX_COMPOSITION_SNAPSHOT_BYTES) {
      throw new Error('Snapshot de composição excede o limite de 64 KiB.');
    }
    return snapshot;
  }

  placedPayload(
    orderId: string,
    items: OrderItem[],
    sale: { total: number; origin: string },
  ): Record<string, unknown> {
    return {
      eventVersion: 1,
      orderId,
      // Valor e origem da venda: sem PII e suficientes para a margem diária.
      total: sale.total,
      origin: sale.origin,
      snapshotVersion: 'order-snapshot/v1',
      items: items.map((item) => ({
        productId: item.productId,
        variantId: item.variantId,
        sku: item.sku,
        pricingVersion: item.pricingSnapshot?.pricingVersion ?? null,
        compositionVersion: item.compositionSnapshot?.version ?? null,
      })),
    };
  }
}
