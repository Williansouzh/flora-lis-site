import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

export type StockLotDocument = HydratedDocument<StockLot>;

/**
 * Lote de estoque (perecibilidade). Cada entrada de mercadoria vira um lote com
 * validade própria — assim o consumo segue FEFO (First-Expire, First-Out: o que
 * vence antes sai antes) e conseguimos alertar sobre flores perto de murchar.
 *
 * `Product.stock` continua sendo a verdade atômica para disponibilidade; o
 * consumo do lote, porém, deixou de ser best-effort: `version` sustenta o
 * compare-and-swap da alocação FEFO (D-011), então duas saídas concorrentes
 * não conseguem consumir a mesma haste.
 */
@Schema({ timestamps: true, toJSON: baseToJSON })
export class StockLot {
  @Prop({ type: Types.ObjectId, ref: 'Product', required: true, index: true })
  productId: Types.ObjectId;

  @Prop({ required: true })
  productName: string;

  /** Quantidade ainda disponível neste lote (decrementa no consumo FEFO). */
  @Prop({ required: true, min: 0 })
  quantity: number;

  /** Quantidade original recebida (para auditoria; não muda). */
  @Prop({ required: true, min: 0 })
  initialQuantity: number;

  /** Data de validade. `null` = não perecível (consumido por último no FEFO). */
  @Prop({ type: Date, default: null, index: true })
  expiresAt: Date | null;

  /** Custo unitário em centavos (opcional; base para margem futura). */
  @Prop({ type: Number, default: null, min: 0 })
  cost: number | null;

  @Prop({ default: '' })
  note: string;

  @Prop({ default: 'sistema' })
  by: string;

  /** Item/local do lote. Opcional em lote anterior ao vínculo de inventário. */
  @Prop({ type: Types.ObjectId, ref: 'InventoryItem', default: null })
  inventoryItemId: Types.ObjectId | null;

  @Prop({ type: Types.ObjectId, ref: 'StockLocation', default: null })
  locationId: Types.ObjectId | null;

  /** Compare-and-swap do consumo: escrita perdida não some em silêncio. */
  @Prop({ required: true, default: 0, min: 0 })
  version: number;

  /**
   * Lote de abertura criado pelo backfill para cobrir saldo que existia sem
   * lote nenhum. Marcado para não se confundir com recebimento real — ele diz
   * "havia estoque aqui", não "esta remessa chegou nesta data".
   */
  @Prop({ required: true, default: false })
  isLegacyOpening: boolean;

  // Preenchido por `timestamps: true` (sem @Prop); declarado para tipagem.
  createdAt: Date;
}

export const StockLotSchema = SchemaFactory.createForClass(StockLot);
tenantScoped(StockLotSchema);

// Consulta FEFO e alerta de vencimento: lotes ativos ordenados por validade.
StockLotSchema.index({ productId: 1, quantity: 1, expiresAt: 1 });
// Alocação por item/local: a consulta que o planner FEFO faz.
StockLotSchema.index({
  tenantId: 1,
  inventoryItemId: 1,
  locationId: 1,
  quantity: 1,
  expiresAt: 1,
});
