import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';

export type ShowcaseItemDocument = HydratedDocument<ShowcaseItem>;

/**
 * Vitrine de exemplo mostrada na landing da PLATAFORMA (/plataforma).
 *
 * É um recurso GLOBAL da plataforma — NÃO leva `tenantScoped`: o superadmin
 * curadora quais lojas aparecem no carrossel para os clientes verem exemplos.
 */
@Schema({ collection: 'showcaseitems', timestamps: true, toJSON: baseToJSON })
export class ShowcaseItem {
  /** Nome exibido no card (ex.: "Floricultura Jardim Secreto"). */
  @Prop({ required: true, trim: true })
  storeName: string;

  /** Imagem da vitrine (upload). */
  @Prop({ required: true })
  imageUrl: string;

  /**
   * Print da versão mobile (opcional). Com ele, o card da landing mostra um
   * celular sobre a captura do desktop; vazio, só a captura do desktop.
   */
  @Prop({ default: '' })
  mobileImageUrl: string;

  /** Link para a loja (opcional). */
  @Prop({ default: '' })
  url: string;

  /** Ordem no carrossel (menor primeiro). */
  @Prop({ default: 0 })
  order: number;

  /** Só itens ativos aparecem na landing. */
  @Prop({ default: true, index: true })
  active: boolean;

  createdAt: Date;
  updatedAt: Date;
}

export const ShowcaseItemSchema = SchemaFactory.createForClass(ShowcaseItem);
