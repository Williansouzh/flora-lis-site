import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

export type StockBalanceDocument = HydratedDocument<StockBalance>;

/**
 * Saldo por item e local. É **projection**: toda linha pode ser reconstruída
 * somando os movimentos correspondentes, e nenhuma decisão de negócio pode
 * depender dela enquanto `Product.stock` continuar sendo a verdade (D-012; o
 * corte é o incremento 028).
 *
 * `version` é o compare-and-swap do saldo: dois movimentos concorrentes sobre
 * o mesmo item não se sobrescrevem, e uma escrita perdida vira divergência
 * visível em vez de saldo silenciosamente errado.
 */
@Schema({ collection: 'stockbalances', timestamps: true, toJSON: baseToJSON })
export class StockBalance {
  @Prop({ type: Types.ObjectId, ref: 'InventoryItem', required: true })
  inventoryItemId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'StockLocation', required: true })
  locationId: Types.ObjectId;

  /** Quantidade física. Nunca negativa. */
  @Prop({ required: true, default: 0, min: 0 })
  onHand: number;

  /** Reservado por pedidos/produção. O incremento 012 passa a movimentá-lo. */
  @Prop({ required: true, default: 0, min: 0 })
  reserved: number;

  /** `onHand - reserved`, materializado para consulta e ordenação. */
  @Prop({ required: true, default: 0 })
  available: number;

  @Prop({ required: true, default: 0, min: 0 })
  version: number;

  @Prop({ type: Date, default: null })
  lastMovementAt: Date | null;
}

export const StockBalanceSchema = SchemaFactory.createForClass(StockBalance);
tenantScoped(StockBalanceSchema, { indexTenantId: false });

StockBalanceSchema.index(
  { tenantId: 1, inventoryItemId: 1, locationId: 1 },
  { unique: true, name: 'tenantId_1_inventoryItemId_1_locationId_1' },
);
StockBalanceSchema.index({ tenantId: 1, locationId: 1, available: 1 });
