import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';

export type AppLogDocument = HydratedDocument<AppLog>;

/** Só o que pede atenção vai para o banco; `log`/`debug` ficam no stdout. */
export const APP_LOG_LEVELS = ['warn', 'error', 'fatal'] as const;
export type AppLogLevel = (typeof APP_LOG_LEVELS)[number];

/** Retenção curta: é ferramenta de depuração, não arquivo histórico. */
export const APP_LOG_RETENTION_DAYS = 14;

/**
 * Avisos e erros da API, para o superadmin ler sem abrir SSH na VPS.
 *
 * NÃO é tenant-scoped de propósito: a tela é da plataforma e precisa ver todas
 * as lojas. A loja de origem fica gravada como `tenantSlug` (texto), e não como
 * `tenantId`, para o plugin de escopo e o `baseToJSON` não interferirem.
 */
@Schema({ collection: 'applogs', timestamps: { createdAt: true, updatedAt: false }, toJSON: baseToJSON })
export class AppLog {
  @Prop({ required: true, enum: APP_LOG_LEVELS })
  level: AppLogLevel;

  /** Contexto do `Logger` (ex.: 'HTTP', 'OrdersService'). */
  @Prop({ default: '' })
  context: string;

  @Prop({ default: '' })
  message: string;

  @Prop({ default: '' })
  stack: string;

  /** Loja ativa no momento do log; vazio em request de plataforma ou cron. */
  @Prop({ default: '' })
  tenantSlug: string;

  @Prop({ default: '' })
  requestId: string;

  createdAt: Date;
}

export const AppLogSchema = SchemaFactory.createForClass(AppLog);

AppLogSchema.index({ createdAt: -1 });
AppLogSchema.index({ level: 1, createdAt: -1 });
AppLogSchema.index({ tenantSlug: 1, createdAt: -1 });
AppLogSchema.index(
  { createdAt: 1 },
  { expireAfterSeconds: APP_LOG_RETENTION_DAYS * 24 * 60 * 60 },
);
