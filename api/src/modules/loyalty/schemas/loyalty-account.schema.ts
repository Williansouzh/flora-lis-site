import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types, Schema as MongooseSchema } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

export type LoyaltyAccountDocument = HydratedDocument<LoyaltyAccount>;

/**
 * Conta de fidelidade de um comprador dentro de UMA loja.
 *
 * A chave canônica é o **e-mail normalizado por tenant**, não o `customerId`:
 * no Flora & Lis o login do comprador é opcional e a maior parte dos pedidos
 * nasce como convidado (ver `Customer.passwordHash` / checkout sem conta). Se
 * a carteira dependesse de conta, o cliente perderia saldo ao comprar sem
 * logar, e ao criar conta depois encontraria uma carteira vazia.
 *
 * `customerId` é preenchido oportunisticamente na primeira compra autenticada
 * e serve só para atalho de leitura — nunca como chave de acúmulo.
 *
 * Os saldos aqui são um CACHE do razão (`LoyaltyEntry`): toda escrita acontece
 * na mesma transação da entrada correspondente, e `reconcile()` recalcula a
 * partir do razão quando há suspeita de divergência. O razão é a verdade.
 */
@Schema({ collection: 'loyaltyaccounts', timestamps: true, toJSON: baseToJSON })
export class LoyaltyAccount {
  @Prop({ required: true, lowercase: true, trim: true })
  email: string;

  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'Customer',
    default: null,
    index: true,
  })
  customerId: Types.ObjectId | null;

  @Prop({ default: '' })
  name: string;

  @Prop({ default: '' })
  phone: string;

  /**
   * Aceite do titular. Enquanto `null` e o programa exigir opt-in, a conta
   * existe mas NÃO acumula — nem pontos, nem cashback, nem histórico de
   * ocasião. Ver `LoyaltyProgram.requireOptIn`.
   */
  @Prop({ type: Date, default: null })
  optInAt: Date | null;

  @Prop({ required: true, min: 0, default: 0 })
  pointsBalance: number;

  /** Saldo de cashback em centavos. */
  @Prop({ required: true, min: 0, default: 0 })
  cashbackBalance: number;

  /** Mercadoria comprada acumulada, em centavos (sem frete nem taxas). */
  @Prop({ required: true, min: 0, default: 0 })
  totalSpent: number;

  @Prop({ required: true, min: 0, default: 0 })
  ordersCount: number;

  /**
   * Categorias distintas já compradas — as "flores plantadas no jardim".
   * Guardamos o id da categoria; o mapeamento para flor/desenho é do frontend,
   * para que renomear uma categoria não apague o jardim de ninguém.
   */
  @Prop({ type: [String], default: [] })
  flowerKinds: string[];

  /** `key` do nível vigente (ver `LoyaltyProgram.tiers`). '' = nenhum. */
  @Prop({ default: '' })
  tierKey: string;

  @Prop({ type: Date, default: null })
  tierReachedAt: Date | null;

  @Prop({ type: Date, default: null })
  lastActivityAt: Date | null;

  /** Código pessoal de indicação, gerado na adesão. */
  @Prop({ default: '' })
  referralCode: string;

  /** Conta que indicou esta — creditada quando o indicado compra. */
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'LoyaltyAccount',
    default: null,
  })
  referredByAccountId: Types.ObjectId | null;

  createdAt: Date;
  updatedAt: Date;
}

export const LoyaltyAccountSchema =
  SchemaFactory.createForClass(LoyaltyAccount);
tenantScoped(LoyaltyAccountSchema);

// Uma conta por e-mail POR LOJA — a chave canônica de acúmulo.
LoyaltyAccountSchema.index({ tenantId: 1, email: 1 }, { unique: true });
// Código de indicação único por loja (só quando existe).
LoyaltyAccountSchema.index(
  { tenantId: 1, referralCode: 1 },
  { unique: true, partialFilterExpression: { referralCode: { $gt: '' } } },
);
