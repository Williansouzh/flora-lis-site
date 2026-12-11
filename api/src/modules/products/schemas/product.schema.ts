import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';
import { VARIANT_ID_PATTERN } from '../product-variants';

export const PRODUCT_CATEGORIES = [
  'romance',
  'buques',
  'eventos',
  'presentes',
  'cartoes',
] as const;
export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

export type ProductDocument = HydratedDocument<Product>;

/** Vídeos curtos por produto, além das fotos (ADR-0005). */
export const PRODUCT_VIDEO_MAX_PER_PRODUCT = 3;
export const PRODUCT_VIDEO_MAX_DURATION_SEC = 30;
/** Caminhos que o upload do painel gera: `/uploads/<loja>/<uuid>.<ext>`. */
export const PRODUCT_VIDEO_URL_PATTERN =
  /^\/uploads\/[a-f\d]{24}\/[a-f\d-]{36}\.(mp4|webm)$/i;
export const PRODUCT_VIDEO_POSTER_URL_PATTERN =
  /^\/uploads\/[a-f\d]{24}\/[a-f\d-]{36}\.webp$/i;

/**
 * Vídeo curto do produto. Sempre acompanha um pôster (imagem) para a vitrine
 * não baixar o vídeo antes de ele aparecer na tela.
 */
@Schema({ _id: false })
export class ProductVideo {
  @Prop({ required: true, match: PRODUCT_VIDEO_URL_PATTERN })
  url: string;

  @Prop({ required: true, match: PRODUCT_VIDEO_POSTER_URL_PATTERN })
  posterUrl: string;

  @Prop({ required: true, min: 0.5, max: PRODUCT_VIDEO_MAX_DURATION_SEC })
  durationSec: number;
}
const ProductVideoSchema = SchemaFactory.createForClass(ProductVideo);

export const VARIANT_INVENTORY_POLICIES = ['shared_product'] as const;
export type VariantInventoryPolicy =
  (typeof VARIANT_INVENTORY_POLICIES)[number];

export const VARIANT_PRODUCTION_POLICIES = [
  'finished_good',
  'composition',
] as const;
export type VariantProductionPolicy =
  (typeof VARIANT_PRODUCTION_POLICIES)[number];

/**
 * Variação de um produto (ex.: tamanho P/M/G, cor). `price` é o preço FINAL
 * da variação em centavos (não um delta). O estoque é compartilhado no nível
 * do produto.
 */
@Schema({ _id: false })
export class ProductVariant {
  /** Identidade estável e opaca. Não deriva do label editável. */
  @Prop({ required: true, match: VARIANT_ID_PATTERN })
  id: string;

  /** SKU próprio da unidade vendável. Ausente enquanto não configurado. */
  @Prop({ trim: true, uppercase: true })
  sku?: string;

  @Prop({ required: true, trim: true })
  label: string;

  @Prop({ required: true, min: 0 })
  price: number;

  @Prop({ required: true, default: true })
  isActive: boolean;

  /**
   * A tarefa 001 só suporta estoque compartilhado. Outras políticas serão
   * adicionadas quando InventoryItem/StockBalance existirem.
   */
  @Prop({
    required: true,
    enum: VARIANT_INVENTORY_POLICIES,
    default: 'shared_product',
  })
  inventoryPolicy: VariantInventoryPolicy;

  /** Define se a unidade é estocada pronta ou produzida por composição. */
  @Prop({
    required: true,
    enum: VARIANT_PRODUCTION_POLICIES,
    default: 'finished_good',
  })
  productionPolicy: VariantProductionPolicy;
}
const ProductVariantSchema = SchemaFactory.createForClass(ProductVariant);

/**
 * Produto da loja. Valores monetários em CENTAVOS (inteiros) para evitar
 * erros de ponto flutuante — mesmo contrato do frontend.
 */
@Schema({ timestamps: true, toJSON: baseToJSON })
export class Product {
  /** Código interno digitável/legível pelo scanner do PDV. */
  @Prop({ default: '', trim: true, uppercase: true })
  sku: string;

  /** EAN/UPC/GTIN. Leitores USB atuam como teclado no campo de busca do PDV. */
  @Prop({ default: '', trim: true })
  barcode: string;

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

  /** Taxonomia dinâmica; `category` permanece durante a janela de transição. */
  @Prop({ type: [Types.ObjectId], default: [] })
  categoryIds: Types.ObjectId[];

  @Prop({ required: true, min: 0 })
  price: number;

  @Prop({ type: Number, default: null, min: 0 })
  discountPrice: number | null;

  /** Custo unitário corrente em centavos (base para margem/lucro). */
  @Prop({ type: Number, default: null, min: 0 })
  cost: number | null;

  @Prop({ type: [String], required: true })
  images: string[];

  /** Vídeos curtos (opcional). `images` continua sendo a fonte das fotos. */
  @Prop({ type: [ProductVideoSchema], default: [] })
  videos: ProductVideo[];

  /** Classificação tributária conferida pelo contador da loja. */
  @Prop({ default: '' }) ncm: string;
  @Prop({ default: '' }) cest: string;
  @Prop({ default: '' }) origem: string;
  @Prop({ default: '' }) cfop: string;
  @Prop({ default: '' }) csosn: string;
  @Prop({ default: '' }) cst: string;
  @Prop({ default: 'UN' }) unidade: string;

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
ProductSchema.index(
  { tenantId: 1, sku: 1 },
  { unique: true, partialFilterExpression: { sku: { $gt: '' } } },
);
ProductSchema.index(
  { tenantId: 1, barcode: 1 },
  { unique: true, partialFilterExpression: { barcode: { $gt: '' } } },
);
ProductSchema.index(
  { tenantId: 1, 'variants.id': 1 },
  {
    unique: true,
    name: 'tenantId_1_variants_id_1',
    partialFilterExpression: { 'variants.id': { $type: 'string' } },
  },
);
ProductSchema.index(
  { tenantId: 1, 'variants.sku': 1 },
  {
    unique: true,
    name: 'tenantId_1_variants_sku_1',
    partialFilterExpression: { 'variants.sku': { $type: 'string' } },
  },
);

// Índice de texto para a busca por nome/descrição.
ProductSchema.index({ name: 'text', description: 'text' });
ProductSchema.index({ tenantId: 1, categoryIds: 1, isActive: 1 });
