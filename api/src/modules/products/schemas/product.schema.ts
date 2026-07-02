import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

export const PRODUCT_CATEGORIES = [
  'romance',
  'buques',
  'eventos',
  'presentes',
  'cartoes',
] as const;
export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

export type ProductDocument = HydratedDocument<Product>;

/**
 * Variação de um produto (ex.: tamanho P/M/G, cor). `price` é o preço FINAL
 * da variação em centavos (não um delta). O estoque é compartilhado no nível
 * do produto.
 */
@Schema({ _id: false })
export class ProductVariant {
  @Prop({ required: true, trim: true })
  label: string;

  @Prop({ required: true, min: 0 })
  price: number;
}
const ProductVariantSchema = SchemaFactory.createForClass(ProductVariant);

/**
 * Produto da loja. Valores monetários em CENTAVOS (inteiros) para evitar
 * erros de ponto flutuante — mesmo contrato do frontend.
 */
@Schema({ timestamps: true, toJSON: baseToJSON })
export class Product {
  @Prop({ required: true, trim: true })
  slug: string;

  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ required: true })
  shortDescription: string;

  @Prop({ required: true })
  description: string;

  @Prop({ required: true, enum: PRODUCT_CATEGORIES, index: true })
  category: ProductCategory;

  @Prop({ required: true, min: 0 })
  price: number;

  @Prop({ type: Number, default: null, min: 0 })
  discountPrice: number | null;

  /** Custo unitário corrente em centavos (base para margem/lucro). */
  @Prop({ type: Number, default: null, min: 0 })
  cost: number | null;

  @Prop({ type: [String], required: true })
  images: string[];

  @Prop({ required: true, min: 0, default: 0 })
  stock: number;

  /** Limite para alerta de estoque baixo (estoque <= limite). */
  @Prop({ required: true, min: 0, default: 3 })
  lowStockThreshold: number;

  @Prop({ required: true, default: true, index: true })
  isActive: boolean;

  @Prop({ required: true, default: false, index: true })
  isFeatured: boolean;

  /** Variações (tamanho/cor). Vazio = produto sem variação. */
  @Prop({ type: [ProductVariantSchema], default: [] })
  variants: ProductVariant[];
}

export const ProductSchema = SchemaFactory.createForClass(Product);
tenantScoped(ProductSchema);

// Slug único POR LOJA (era global na era single-tenant).
ProductSchema.index({ tenantId: 1, slug: 1 }, { unique: true });

// Índice de texto para a busca por nome/descrição.
ProductSchema.index({ name: 'text', description: 'text' });
