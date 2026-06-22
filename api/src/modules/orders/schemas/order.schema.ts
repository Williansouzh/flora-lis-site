import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types, Schema as MongooseSchema } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';

export const ORDER_STATUSES = [
  'pendente',
  'confirmado',
  'em_preparo',
  'em_entrega',
  'entregue',
  'cancelado',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export type OrderDocument = HydratedDocument<Order>;

@Schema({ _id: false })
export class OrderItem {
  @Prop({ required: true })
  productId: string;

  @Prop({ required: true })
  name: string;

  @Prop({ required: true, min: 0 })
  unitPrice: number;

  @Prop({ required: true, min: 1 })
  quantity: number;
}
const OrderItemSchema = SchemaFactory.createForClass(OrderItem);

@Schema({ _id: false })
export class DeliveryAddress {
  @Prop({ required: true })
  recipientName: string;

  @Prop({ required: true })
  street: string;

  @Prop({ required: true })
  number: string;

  @Prop({ default: '' })
  complement: string;

  @Prop({ required: true })
  neighborhood: string;

  @Prop({ required: true })
  city: string;

  @Prop({ required: true })
  state: string;

  @Prop({ required: true })
  zipCode: string;

  @Prop({ default: '' })
  deliveryNotes: string;
}
const DeliveryAddressSchema = SchemaFactory.createForClass(DeliveryAddress);

/**
 * Pedido. O total é SEMPRE recalculado no servidor a partir do catálogo.
 * `accessToken` permite a página de sucesso (pública) ler o pedido sem expor
 * o id; `customerId` vincula o pedido a um cliente logado (login é opcional).
 */
@Schema({ timestamps: { createdAt: true, updatedAt: false }, toJSON: baseToJSON })
export class Order {
  @Prop({ type: [OrderItemSchema], required: true })
  items: OrderItem[];

  @Prop({ required: true, min: 0 })
  subtotal: number;

  @Prop({ required: true, min: 0 })
  discount: number;

  @Prop({ required: true, min: 0 })
  total: number;

  @Prop({ required: true })
  customerName: string;

  @Prop({ required: true })
  customerPhone: string;

  @Prop({ type: DeliveryAddressSchema, required: true })
  address: DeliveryAddress;

  @Prop({ type: String, default: null })
  deliveryDate: string | null;

  @Prop({ required: true, default: 'pix' })
  paymentMethod: string;

  @Prop({ required: true, enum: ORDER_STATUSES, default: 'pendente', index: true })
  status: OrderStatus;

  @Prop({ required: true, index: true })
  accessToken: string;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Customer', default: null, index: true })
  customerId: Types.ObjectId | null;
}

export const OrderSchema = SchemaFactory.createForClass(Order);
