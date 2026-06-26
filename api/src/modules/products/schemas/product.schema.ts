import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';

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
 * Produto da loja. Valores monetários em CENTAVOS (inteiros) para evitar
 * erros de ponto flutuante — mesmo contrato do frontend.
 */
@Schema({ timestamps: true, toJSON: baseToJSON })
export class Product {
  @Prop({ required: true, unique: true, index: true, trim: true })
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
}

export const ProductSchema = SchemaFactory.createForClass(Product);

// Índice de texto para a busca por nome/descrição.
ProductSchema.index({ name: 'text', description: 'text' });
