import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { SUPPORTED_LOCALES, type Locale } from 'src/common/i18n/locales';

export type TranslationOverrideDocument = HydratedDocument<TranslationOverride>;

/**
 * Uma mensagem editada pelo superadmin, sobrepondo o baseline em arquivo.
 *
 * O catálogo versionado em `messages/` continua sendo a FORMA das chaves e a
 * rede de segurança: se esta coleção estiver vazia ou o banco fora do ar, a
 * tela renderiza o baseline em vez de quebrar.
 *
 * ATENÇÃO — esta coleção NÃO leva `tenantScoped()`, e é a segunda de negócio
 * sem escopo de tenant (a outra é `tenants`). Tradução é da PLATAFORMA: uma
 * loja não traduz o sistema. Escopar por tenant aqui criaria um catálogo
 * divergente por loja, que é exatamente o que a decisão de não traduzir
 * conteúdo do lojista afastou.
 */
@Schema({ collection: 'translation_overrides', timestamps: true, toJSON: baseToJSON })
export class TranslationOverride {
  @Prop({ required: true, enum: SUPPORTED_LOCALES, index: true })
  locale: Locale;

  /**
   * Chave completa, como o componente a pede: `admin.orders.actions.pendente`.
   * DEVE existir no baseline — o painel traduz chaves, nunca as inventa.
   */
  @Prop({ required: true, trim: true })
  key: string;

  /** Mensagem ICU. Validada na ESCRITA, nunca na leitura. */
  @Prop({ required: true })
  value: string;

  /**
   * Hash do texto do baseline no momento da tradução. Quando o desenvolvedor
   * muda o original em pt-BR, este valor deixa de bater e o painel marca a
   * tradução como envelhecida — sem isso, o catálogo apodrece em silêncio.
   */
  @Prop({ required: true })
  baselineHash: string;

  @Prop({ type: Types.ObjectId, required: true })
  updatedBy: Types.ObjectId;

  updatedAt: Date;
}

export const TranslationOverrideSchema =
  SchemaFactory.createForClass(TranslationOverride);

// Uma tradução por chave por idioma.
TranslationOverrideSchema.index({ locale: 1, key: 1 }, { unique: true });
