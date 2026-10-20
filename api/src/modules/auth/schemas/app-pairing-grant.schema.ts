import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type AppPairingGrantDocument = HydratedDocument<AppPairingGrant>;

/**
 * Grant opaco, de uso único, que leva a sessão do painel para o app móvel
 * Minhas Lojas (QR code de "App móvel"). Mesmo desenho do grant de
 * impersonação: só o hash fica no banco e o TTL apaga o que expirou.
 */
@Schema({ collection: 'apppairinggrants', timestamps: true })
export class AppPairingGrant {
  @Prop({ required: true, unique: true, index: true })
  codeHash: string;

  @Prop({ required: true, type: Types.ObjectId, index: true })
  tenantId: Types.ObjectId;

  @Prop({ required: true, type: Types.ObjectId })
  adminUserId: Types.ObjectId;

  /** Versão da sessão ao gerar: "sair de todos os dispositivos" invalida o QR. */
  @Prop({ required: true, default: 0 })
  sessionVersion: number;

  @Prop({ required: true })
  expiresAt: Date;

  @Prop({ default: false })
  used: boolean;
}

export const AppPairingGrantSchema = SchemaFactory.createForClass(AppPairingGrant);
AppPairingGrantSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
