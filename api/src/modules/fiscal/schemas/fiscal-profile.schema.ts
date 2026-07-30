import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

export type FiscalProfileDocument = HydratedDocument<FiscalProfile>;

@Schema({ collection: 'fiscalprofiles', timestamps: true, toJSON: baseToJSON })
export class FiscalProfile {
  @Prop({ required: true, default: false })
  enabled: boolean;

  @Prop({ required: true, default: true })
  draftMode: boolean;

  @Prop({ required: true, enum: ['homologacao', 'producao'], default: 'homologacao' })
  environment: 'homologacao' | 'producao';

  @Prop({ default: '' }) cnpj: string;
  @Prop({ default: '' }) razaoSocial: string;
  @Prop({ default: '' }) inscricaoEstadual: string;
  @Prop({ enum: ['simples', 'mei', 'normal', ''], default: '' })
  regime: 'simples' | 'mei' | 'normal' | '';
  @Prop({ default: '' }) certificateA1: string;
  @Prop({ default: '' }) certificatePassword: string;
  @Prop({ default: '' }) csc: string;
  @Prop({ default: '' }) cscId: string;
  @Prop({ default: '' }) providerRef: string;
  @Prop({ enum: ['nfce', 'nfe'], default: 'nfce' }) docTypeDefault: 'nfce' | 'nfe';
  @Prop({ default: false }) pdvFiscalDefault: boolean;
  @Prop({ default: '' }) street: string;
  @Prop({ default: '' }) number: string;
  @Prop({ default: '' }) complement: string;
  @Prop({ default: '' }) neighborhood: string;
  @Prop({ default: '' }) city: string;
  @Prop({ default: '' }) state: string;
  @Prop({ default: '' }) zipCode: string;
}

export const FiscalProfileSchema = SchemaFactory.createForClass(FiscalProfile);
tenantScoped(FiscalProfileSchema);
