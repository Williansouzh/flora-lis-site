import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

/**
 * `claimed` é a linha reservada antes de dar entrada no estoque; `applied` é a
 * que virou lote e movimento. A distinção existe para que uma queda no meio do
 * recebimento deixe uma linha **visivelmente pendente** em vez de transformar
 * a próxima tentativa em entrada duplicada — o erro que ninguém percebe
 * olhando o saldo.
 */
export const RECEIPT_LINE_STATES = ['claimed', 'applied'] as const;
export type ReceiptLineState = (typeof RECEIPT_LINE_STATES)[number];

@Schema({ _id: false })
export class GoodsReceiptLine {
  @Prop({ type: MongooseSchema.Types.ObjectId, required: true })
  productId: Types.ObjectId;

  @Prop({ required: true, maxlength: 200 })
  productName: string;

  @Prop({ required: true, min: 1 })
  quantity: number;

  /** Custo unitário do que chegou; pode divergir do combinado. */
  @Prop({ required: true, min: 0 })
  unitCost: number;

  @Prop({ type: Date, default: null })
  expiresAt: Date | null;

  @Prop({ required: true, enum: RECEIPT_LINE_STATES, default: 'claimed' })
  state: ReceiptLineState;

  /** Movimento de entrada gerado. Nulo em linha reservada e não confirmada. */
  @Prop({ type: MongooseSchema.Types.ObjectId, default: null })
  movementId: Types.ObjectId | null;
}
const GoodsReceiptLineSchema = SchemaFactory.createForClass(GoodsReceiptLine);

export type GoodsReceiptDocument = HydratedDocument<GoodsReceipt>;

/**
 * Uma conferência de mercadoria contra uma compra (D-023).
 *
 * A compra já registrava **quanto** havia chegado; faltava o fato: quem
 * recebeu, quando, a que custo e com qual movimento de estoque. É esse
 * registro que também torna o recebimento idempotente.
 */
@Schema({ collection: 'goodsreceipts', timestamps: true, toJSON: baseToJSON })
export class GoodsReceipt {
  @Prop({ type: MongooseSchema.Types.ObjectId, required: true })
  purchaseOrderId: Types.ObjectId;

  @Prop({ type: [GoodsReceiptLineSchema], default: [] })
  lines: GoodsReceiptLine[];

  @Prop({ default: '', maxlength: 300 })
  notes: string;

  @Prop({ default: 'sistema', maxlength: 120 })
  receivedBy: string;

  @Prop({ type: Date, default: Date.now })
  receivedAt: Date;

  /** Reenviar a mesma conferência não dá entrada duas vezes. */
  @Prop({ required: true })
  idempotencyKey: string;
}

export const GoodsReceiptSchema = SchemaFactory.createForClass(GoodsReceipt);
tenantScoped(GoodsReceiptSchema);

GoodsReceiptSchema.index({ tenantId: 1, idempotencyKey: 1 }, { unique: true });
GoodsReceiptSchema.index({ tenantId: 1, purchaseOrderId: 1, receivedAt: -1 });
