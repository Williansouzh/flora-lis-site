import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

/**
 * Fila de montagem (D-014): `planned → allocated → assembling → ready`, com
 * `blocked` e `cancelled` como saídas. Bloqueado volta para a fila quando o
 * material aparece — faltar flor é rotina, não fim de linha.
 */
export const ASSEMBLY_STATES = [
  'planned',
  'allocated',
  'assembling',
  'ready',
  'blocked',
  'cancelled',
] as const;
export type AssemblyState = (typeof ASSEMBLY_STATES)[number];

export const ASSEMBLY_TRANSITIONS: Record<AssemblyState, AssemblyState[]> = {
  planned: ['blocked'],
  allocated: ['planned', 'blocked'],
  assembling: ['allocated'],
  ready: ['assembling'],
  blocked: ['planned', 'allocated', 'assembling'],
  cancelled: ['planned', 'allocated', 'assembling', 'blocked'],
};

/** Linha da receita congelada no pedido, replicada para a bancada. */
@Schema({ _id: false })
export class AssemblyJobLine {
  @Prop({ required: true }) inventoryItemId: string;
  @Prop({ required: true, min: Number.EPSILON }) quantityPerUnit: number;
  @Prop({ required: true }) unit: string;
  @Prop({ required: true, min: 0, max: 100 }) expectedWastePercent: number;
  @Prop({ required: true }) required: boolean;
  @Prop({ type: String, default: null }) flexibleGroup: string | null;
}
const AssemblyJobLineSchema = SchemaFactory.createForClass(AssemblyJobLine);

export type AssemblyJobDocument = HydratedDocument<AssemblyJob>;

/**
 * Unidade de trabalho da bancada: um item composto de um pedido.
 *
 * A receita vem **congelada do pedido**, não do template atual: republicar a
 * composição amanhã não pode mudar o que a florista já começou a montar hoje.
 */
@Schema({ collection: 'assemblyjobs', timestamps: true, toJSON: baseToJSON })
export class AssemblyJob {
  @Prop({ type: Types.ObjectId, ref: 'Order', required: true })
  orderId: Types.ObjectId;

  /** Posição do item no pedido: é o que torna o job único e reencontrável. */
  @Prop({ required: true, min: 0 })
  orderItemIndex: number;

  @Prop({ type: String, default: null })
  variantId: string | null;

  @Prop({ required: true })
  productName: string;

  @Prop({ required: true, min: 1 })
  quantity: number;

  @Prop({ required: true })
  compositionVersionId: string;

  @Prop({ required: true, min: 1 })
  compositionVersion: number;

  @Prop({ type: [AssemblyJobLineSchema], default: [] })
  lines: AssemblyJobLine[];

  @Prop({ required: true, enum: ASSEMBLY_STATES, default: 'planned' })
  state: AssemblyState;

  @Prop({ required: true, default: 0, min: 0 })
  version: number;

  /** Data prometida: é ela que ordena a fila da bancada. */
  @Prop({ type: String, default: null })
  dueDate: string | null;

  @Prop({ type: Date, default: null }) allocatedAt: Date | null;
  @Prop({ type: Date, default: null }) startedAt: Date | null;
  @Prop({ type: Date, default: null }) readyAt: Date | null;

  @Prop({ default: '', maxlength: 300 })
  blockedReason: string;
}

export const AssemblyJobSchema = SchemaFactory.createForClass(AssemblyJob);
tenantScoped(AssemblyJobSchema, { indexTenantId: false });

AssemblyJobSchema.index(
  { tenantId: 1, orderId: 1, orderItemIndex: 1 },
  { unique: true, name: 'tenantId_1_orderId_1_orderItemIndex_1' },
);
AssemblyJobSchema.index({ tenantId: 1, state: 1, dueDate: 1 });
