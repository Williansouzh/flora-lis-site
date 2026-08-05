import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types, Schema as MongooseSchema } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

export type CouponRedemptionDocument = HydratedDocument<CouponRedemption>;

/**
 * Um uso de cupom, gravado na MESMA transação do pedido.
 *
 * Existe por dois motivos que o contador `usedCount` não resolve:
 *  - **limite por cliente**: sem saber QUEM usou, "1 por pessoa" é impossível;
 *  - **medição**: o lojista quer saber quanto de receita cada cupom trouxe,
 *    e não só quantas vezes foi digitado.
 *
 * Guardar isto aqui, e não em `orders`, evita que o módulo de cupons dependa
 * do módulo de pedidos (que já depende dele) só para contar.
 */
@Schema({
  collection: 'couponredemptions',
  timestamps: { createdAt: true, updatedAt: false },
  toJSON: baseToJSON,
})
export class CouponRedemption {
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'Coupon',
    required: true,
    index: true,
  })
  couponId: Types.ObjectId;

  @Prop({ required: true, uppercase: true, trim: true })
  code: string;

  /** E-mail do comprador, normalizado. Vazio em pedido sem e-mail (PDV). */
  @Prop({ default: '', lowercase: true, trim: true })
  email: string;

  @Prop({ required: true })
  orderId: string;

  /** Desconto concedido, em centavos. */
  @Prop({ required: true, min: 0 })
  discount: number;

  /** Total do pedido em que o cupom foi usado — a receita atribuída. */
  @Prop({ required: true, min: 0 })
  orderTotal: number;

  createdAt: Date;
}

export const CouponRedemptionSchema =
  SchemaFactory.createForClass(CouponRedemption);
tenantScoped(CouponRedemptionSchema);

// Um registro por pedido: retry do checkout não conta duas vezes.
CouponRedemptionSchema.index(
  { tenantId: 1, couponId: 1, orderId: 1 },
  { unique: true },
);
// Limite por cliente.
CouponRedemptionSchema.index({ tenantId: 1, couponId: 1, email: 1 });
