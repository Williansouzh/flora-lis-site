import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

export const CUSTOM_ORDER_OCCASIONS = [
  'aniversario',
  'romance',
  'luto',
  'agradecimento',
  'nascimento',
  'casamento',
  'outro',
] as const;
export type CustomOrderOccasion = (typeof CUSTOM_ORDER_OCCASIONS)[number];

export const CUSTOM_ORDER_CONTAINERS = [
  'cesta_vime',
  'caixa',
  'vaso',
  'buque_papel',
  'outro',
] as const;
export type CustomOrderContainer = (typeof CUSTOM_ORDER_CONTAINERS)[number];

export const CUSTOM_ORDER_SIZES = ['pequeno', 'medio', 'grande'] as const;
export type CustomOrderSize = (typeof CUSTOM_ORDER_SIZES)[number];

export const CUSTOM_ORDER_COLOR_PALETTES = [
  'brancas',
  'rosa_pastel',
  'vermelhas_vibrantes',
  'tons_outono',
  'mix_colorido',
] as const;
export type CustomOrderColorPalette = (typeof CUSTOM_ORDER_COLOR_PALETTES)[number];

export const CUSTOM_ORDER_FLOWER_PREFERENCES = [
  'rosas',
  'girassois',
  'lirios',
  'orquideas',
  'hortensias',
  'sem_preferencia',
] as const;
export type CustomOrderFlowerPreference = (typeof CUSTOM_ORDER_FLOWER_PREFERENCES)[number];

export const CUSTOM_ORDER_BUDGET_RANGES = [
  'ate_100',
  '100_200',
  '200_350',
  'acima_350',
  'sem_preferencia',
] as const;
export type CustomOrderBudgetRange = (typeof CUSTOM_ORDER_BUDGET_RANGES)[number];

export const CUSTOM_ORDER_STATUSES = ['pending', 'quoted', 'approved', 'rejected'] as const;
export type CustomOrderStatus = (typeof CUSTOM_ORDER_STATUSES)[number];

export type CustomOrderRequestDocument = HydratedDocument<CustomOrderRequest>;

/**
 * Solicitação de cesta/pedido personalizado montada pelo cliente num
 * configurador guiado (recipiente, flores, cores, orçamento...). Não é um
 * pedido com preço fechado: vira uma fila para a loja orçar e confirmar
 * manualmente por telefone/WhatsApp, por isso não toca em estoque nem em
 * pagamento.
 */
@Schema({ collection: 'custom_order_requests', timestamps: true, toJSON: baseToJSON })
export class CustomOrderRequest {
  @Prop({ required: true })
  customerName: string;

  @Prop({ required: true })
  customerPhone: string;

  @Prop({ default: '' })
  customerEmail: string;

  @Prop({ type: String, enum: CUSTOM_ORDER_OCCASIONS, default: null })
  occasion: CustomOrderOccasion | null;

  @Prop({ required: true, enum: CUSTOM_ORDER_CONTAINERS })
  containerType: CustomOrderContainer;

  @Prop({ required: true, enum: CUSTOM_ORDER_SIZES })
  size: CustomOrderSize;

  @Prop({ type: [String], enum: CUSTOM_ORDER_COLOR_PALETTES, default: [] })
  colorPalette: CustomOrderColorPalette[];

  @Prop({ type: [String], enum: CUSTOM_ORDER_FLOWER_PREFERENCES, default: [] })
  flowerPreferences: CustomOrderFlowerPreference[];

  @Prop({ default: '' })
  ribbon: string;

  @Prop({ default: '' })
  cardMessage: string;

  @Prop({ type: String, enum: CUSTOM_ORDER_BUDGET_RANGES, default: null })
  budgetRange: CustomOrderBudgetRange | null;

  @Prop({ type: Date, default: null })
  desiredDate: Date | null;

  @Prop({ default: '' })
  notes: string;

  @Prop({ type: String, enum: CUSTOM_ORDER_STATUSES, default: 'pending', index: true })
  status: CustomOrderStatus;

  /** Valor orçado pela loja, em centavos. `null` enquanto ainda não há orçamento. */
  @Prop({ type: Number, default: null, min: 0 })
  quotedPrice: number | null;

  /** Anotação interna da loja (não visível ao cliente neste v1). */
  @Prop({ default: '' })
  adminNotes: string;

  createdAt: Date;
  updatedAt: Date;
}

export const CustomOrderRequestSchema = SchemaFactory.createForClass(CustomOrderRequest);
tenantScoped(CustomOrderRequestSchema);
CustomOrderRequestSchema.index({ status: 1, createdAt: -1 });
