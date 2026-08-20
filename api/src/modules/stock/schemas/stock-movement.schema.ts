import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

export const STOCK_MOVEMENT_TYPES = [
  'venda', // saída por pedido
  'entrada', // reposição/compra
  'ajuste', // correção manual (±)
  'perda', // descarte/quebra (flores murcham)
  'opening_balance', // saldo inicial importado para a projection de estoque
  'consumo', // material consumido por um job de montagem
] as const;
export type StockMovementType = (typeof STOCK_MOVEMENT_TYPES)[number];

export type StockMovementDocument = HydratedDocument<StockMovement>;

/**
 * Registro imutável de cada alteração de estoque (ledger). Em vez de só mutar
 * `Product.stock`, toda mudança vira um movimento auditável — quem fez, quando,
 * por quê e qual foi o saldo resultante.
 */
@Schema({ timestamps: { createdAt: true, updatedAt: false }, toJSON: baseToJSON })
export class StockMovement {
  /**
   * Produto de catálogo afetado. Nulo em movimento de **material**: haste,
   * folhagem e embalagem não são produtos vendáveis, e forçar um id aqui
   * inventaria uma relação que não existe.
   */
  @Prop({ type: Types.ObjectId, ref: 'Product', default: null, index: true })
  productId: Types.ObjectId | null;

  @Prop({ required: true })
  productName: string;

  @Prop({ required: true, enum: STOCK_MOVEMENT_TYPES, index: true })
  type: StockMovementType;

  /** Variação aplicada ao estoque (negativa em venda/perda). */
  @Prop({ required: true })
  delta: number;

  /** Estoque resultante após o movimento (para auditoria). */
  @Prop({ required: true })
  resultingStock: number;

  @Prop({ default: '' })
  note: string;

  /** Nome do responsável (admin) ou "sistema" (vendas automáticas). */
  @Prop({ default: 'sistema' })
  by: string;

  @Prop({ type: Types.ObjectId, ref: 'Order', default: null })
  orderId: Types.ObjectId | null;

  /** Chave técnica para tornar movimentos disparados pela outbox idempotentes. */
  @Prop({ type: String, default: null })
  sourceKey: string | null;

  /**
   * Item de inventário afetado. Opcional enquanto `Product.stock` for a
   * verdade: movimento antigo continua legível só com `productId`.
   */
  @Prop({ type: Types.ObjectId, ref: 'InventoryItem', default: null })
  inventoryItemId: Types.ObjectId | null;

  @Prop({ type: Types.ObjectId, ref: 'StockLocation', default: null })
  locationId: Types.ObjectId | null;
}

export const StockMovementSchema = SchemaFactory.createForClass(StockMovement);
tenantScoped(StockMovementSchema);
StockMovementSchema.index({
  tenantId: 1,
  inventoryItemId: 1,
  locationId: 1,
  createdAt: 1,
});
StockMovementSchema.index(
  { tenantId: 1, sourceKey: 1 },
  {
    unique: true,
    partialFilterExpression: { sourceKey: { $type: 'string' } },
  },
);
