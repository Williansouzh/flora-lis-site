import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types, Schema as MongooseSchema } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';
import {
  GIFT_CARD_FINISHES,
  GiftCardTextBox,
  GiftCardTextBoxSchema,
  type GiftCardFinish,
} from '../../settings/schemas/settings.schema';

export const DELIVERY_TIME_WINDOWS = ['manha', 'tarde', 'noite'] as const;
export type DeliveryTimeWindow = (typeof DELIVERY_TIME_WINDOWS)[number];

export const ORDER_STATUSES = [
  'pendente',
  'confirmado',
  'em_preparo',
  'em_entrega',
  'entregue',
  'cancelado',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** Rótulo que o cliente lê. Um só lugar, para as mensagens não divergirem. */
export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pendente: 'Pendente',
  confirmado: 'Confirmado',
  em_preparo: 'Em preparo',
  em_entrega: 'Em entrega',
  entregue: 'Entregue',
  cancelado: 'Cancelado',
};

export const PAYMENT_STATUSES = [
  'pending',
  'approved',
  'rejected',
  'cancelled',
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const PAYMENT_RAILS = ['mercadopago', 'pix_offline'] as const;
export type PaymentRail = (typeof PAYMENT_RAILS)[number];

export const PAYMENT_INITIALIZATION_STATUSES = [
  'pending',
  'processing',
  'ready',
  'failed',
] as const;
export type PaymentInitializationStatus =
  (typeof PAYMENT_INITIALIZATION_STATUSES)[number];

export const REFUND_STATUSES = [
  'not_required',
  'processing',
  'refunded',
  'failed',
] as const;
export type RefundStatus = (typeof REFUND_STATUSES)[number];

export const PAYMENT_RECONCILIATION_ISSUES = [
  'approved_after_order_cancelled',
  'payment_failed_after_fulfillment_started',
  'refund_failed',
  'refund_completed_order_not_cancelled',
  'payment_initialization_failed',
] as const;
export type PaymentReconciliationIssue =
  (typeof PAYMENT_RECONCILIATION_ISSUES)[number];

/**
 * O que o comprador autoriza em caso de falta de material (D-015). Pedido
 * antigo e pedido sem escolha assumem `ask_me`: na dúvida, pergunta-se.
 */
export const SUBSTITUTION_CHOICES = ['exact', 'preapproved', 'ask_me'] as const;
export type SubstitutionChoice = (typeof SUBSTITUTION_CHOICES)[number];

export const DELIVERY_METHODS = ['entrega', 'retirada'] as const;
export type DeliveryMethod = (typeof DELIVERY_METHODS)[number];

export type OrderDocument = HydratedDocument<Order>;

export const ORDER_SNAPSHOT_VERSIONS = ['legacy', 'order-snapshot/v1'] as const;
export type OrderSnapshotVersion = (typeof ORDER_SNAPSHOT_VERSIONS)[number];

@Schema({ _id: false })
export class OrderItemPricingSnapshot {
  @Prop({ required: true, default: 'order-item-price/v1' })
  pricingVersion: 'order-item-price/v1';

  @Prop({ required: true, min: 0 })
  listUnitPrice: number;

  @Prop({ required: true, min: 0 })
  unitPrice: number;
}
const OrderItemPricingSnapshotSchema = SchemaFactory.createForClass(
  OrderItemPricingSnapshot,
);

@Schema({ _id: false })
export class OrderCompositionLineSnapshot {
  @Prop({ required: true }) inventoryItemId: string;
  @Prop({ required: true, min: Number.EPSILON }) quantity: number;
  @Prop({ required: true }) unit: string;
  @Prop({ required: true, min: 0, max: 100 }) expectedWastePercent: number;
  @Prop({ required: true }) required: boolean;
  @Prop({ type: String, default: null }) flexibleGroup: string | null;
}
const OrderCompositionLineSnapshotSchema = SchemaFactory.createForClass(
  OrderCompositionLineSnapshot,
);

@Schema({ _id: false })
export class OrderCompositionSnapshot {
  @Prop({ required: true }) templateId: string;
  @Prop({ required: true }) versionId: string;
  @Prop({ required: true, min: 1 }) version: number;
  @Prop({ type: [OrderCompositionLineSnapshotSchema], required: true })
  lines: OrderCompositionLineSnapshot[];
}
const OrderCompositionSnapshotSchema = SchemaFactory.createForClass(
  OrderCompositionSnapshot,
);

/**
 * Promessa de entrega congelada (D-016). Guarda a cotação que o comprador viu:
 * identidade, zona, taxa, data e janela. Mudança posterior de zona ou tabela
 * não reescreve o que foi prometido.
 */
@Schema({ _id: false })
export class OrderPromiseSnapshot {
  @Prop({ required: true, default: 'delivery-promise/v1' })
  promiseVersion: 'delivery-promise/v1';

  @Prop({ required: true }) promiseId: string;
  @Prop({ required: true, enum: DELIVERY_METHODS }) method: DeliveryMethod;
  @Prop({ type: String, default: null }) zoneId: string | null;
  @Prop({ default: '' }) zoneName: string;
  @Prop({ required: true, min: 0 }) fee: number;
  @Prop({ required: true }) date: string;
  @Prop({ enum: [...DELIVERY_TIME_WINDOWS, null], default: null, type: String })
  window: DeliveryTimeWindow | null;
  @Prop({ type: Date, required: true }) quotedAt: Date;
}
const OrderPromiseSnapshotSchema = SchemaFactory.createForClass(
  OrderPromiseSnapshot,
);

@Schema({ _id: false })
export class OrderItem {
  @Prop({ required: true })
  productId: string;

  @Prop({ required: true })
  name: string;

  /** Variação escolhida (ex.: "M", "Vermelho"). null = produto sem variação. */
  @Prop({ type: String, default: null })
  variantLabel: string | null;

  /** Identidade estável; null em item simples ou pedido legado não resolvido. */
  @Prop({ type: String, default: null })
  variantId?: string | null;

  /** SKU congelado no momento da venda. */
  @Prop({ type: String, default: null })
  sku?: string | null;

  @Prop({ required: true, min: 0 })
  unitPrice: number;

  /** Custo unitário no momento da venda (centavos) — congela o COGS p/ margem. */
  @Prop({ required: true, min: 0, default: 0 })
  unitCost: number;

  @Prop({ required: true, min: 1 })
  quantity: number;

  @Prop({ type: OrderItemPricingSnapshotSchema, default: null })
  pricingSnapshot?: OrderItemPricingSnapshot | null;

  @Prop({ type: OrderCompositionSnapshotSchema, default: null })
  compositionSnapshot?: OrderCompositionSnapshot | null;
}
const OrderItemSchema = SchemaFactory.createForClass(OrderItem);

export const RESOLUTION_TYPES = ['refund', 'substitution'] as const;
export type ResolutionType = (typeof RESOLUTION_TYPES)[number];

export const REFUND_METHODS = ['gateway', 'manual'] as const;
export type RefundMethod = (typeof REFUND_METHODS)[number];

/** Item afetado por uma resolução (devolvido, ou o substituto que entrou). */
@Schema({ _id: false })
export class ResolutionItem {
  @Prop({ required: true })
  productId: string;

  @Prop({ required: true })
  name: string;

  @Prop({ required: true, min: 1 })
  quantity: number;
}
const ResolutionItemSchema = SchemaFactory.createForClass(ResolutionItem);

/**
 * Registro append-only de um ajuste pós-venda: devolução (reembolso parcial,
 * com ou sem retorno ao estoque) ou substituição (troca de item — realidade de
 * floricultura). Os `items` originais do pedido NÃO são mutados: eles são o
 * registro fiscal da venda; a resolução documenta o que mudou depois.
 */
@Schema({ _id: true })
export class OrderResolution {
  @Prop({ required: true, enum: RESOLUTION_TYPES })
  type: ResolutionType;

  @Prop({ required: true, maxlength: 500 })
  reason: string;

  /** Valor reembolsado em centavos (0 para substituição sem devolução de dinheiro). */
  @Prop({ required: true, min: 0, default: 0 })
  amount: number;

  /** Como o dinheiro voltou: `gateway` (MP) ou `manual` (loja via Pix). */
  @Prop({ type: String, enum: REFUND_METHODS, default: null })
  method: RefundMethod | null;

  /** Identificador do reembolso no gateway (quando `method === 'gateway'`). */
  @Prop({ type: String, default: null })
  gatewayRefundId: string | null;

  /** Itens devolvidos (refund) ou o item retirado (substitution). */
  @Prop({ type: [ResolutionItemSchema], default: [] })
  items: ResolutionItem[];

  /** Item que ENTROU no lugar (só substituição). */
  @Prop({ type: ResolutionItemSchema, default: null })
  substitute: ResolutionItem | null;

  /** Os itens de `items` voltaram ao estoque? */
  @Prop({ required: true, default: false })
  restocked: boolean;

  /** E-mail do operador que registrou a resolução. */
  @Prop({ default: '' })
  createdBy: string;

  @Prop({ type: Date, default: Date.now })
  createdAt: Date;
}
const OrderResolutionSchema = SchemaFactory.createForClass(OrderResolution);

/**
 * Estados de uma rodada de aprovação do buquê pronto:
 * - `awaiting`: foto enviada, esperando o comprador dentro do prazo;
 * - `approved`: o comprador aprovou;
 * - `changes_requested`: o comprador pediu ajustes (a loja manda nova foto);
 * - `expired`: o prazo terminou sem resposta;
 * - `released`: a loja liberou o envio por conta própria;
 * - `replaced`: uma foto mais nova substituiu esta antes da resposta.
 */
export const BOUQUET_PREVIEW_STATES = [
  'awaiting',
  'approved',
  'changes_requested',
  'expired',
  'released',
  'replaced',
] as const;
export type BouquetPreviewState = (typeof BOUQUET_PREVIEW_STATES)[number];

/** O que acontece quando o prazo de resposta termina sem decisão. */
export const BOUQUET_TIMEOUT_ACTIONS = ['ship', 'hold'] as const;
export type BouquetTimeoutAction = (typeof BOUQUET_TIMEOUT_ACTIONS)[number];

/**
 * Uma rodada de "olha como ficou": a foto do buquê pronto que a loja manda
 * antes de despachar. Existe porque a reclamação nº 1 de floricultura online
 * é receber um arranjo diferente do que se comprou — aqui o comprador vê o
 * buquê de verdade e aprova ou pede ajuste antes de ele sair da loja.
 *
 * Append-only: um pedido de ajuste gera uma rodada nova, e o histórico mostra
 * o que foi pedido e o que mudou.
 */
@Schema({ _id: true })
export class BouquetPreview {
  @Prop({ required: true, maxlength: 2048 })
  photoUrl: string;

  /** Recado da florista junto da foto ("trocamos a fita por uma rosa"). */
  @Prop({ default: '', maxlength: 500 })
  storeNote: string;

  @Prop({ required: true, enum: BOUQUET_PREVIEW_STATES, default: 'awaiting' })
  state: BouquetPreviewState;

  @Prop({ type: Date, required: true })
  sentAt: Date;

  @Prop({ type: Date, required: true })
  expiresAt: Date;

  /** Regra de prazo vigente no envio — congelada, como a versão da política. */
  @Prop({ required: true, enum: BOUQUET_TIMEOUT_ACTIONS, default: 'ship' })
  onTimeout: BouquetTimeoutAction;

  /** O que o comprador pediu para mudar (ou o recado da aprovação). */
  @Prop({ default: '', maxlength: 1000 })
  customerComment: string;

  @Prop({ type: Date, default: null })
  decidedAt: Date | null;

  /** `customer`, `system` (prazo) ou o e-mail de quem liberou na loja. */
  @Prop({ default: '' })
  decidedBy: string;

  /** E-mail do operador que enviou a foto. */
  @Prop({ default: '' })
  sentBy: string;
}
const BouquetPreviewSchema = SchemaFactory.createForClass(BouquetPreview);

/** Canal de origem do pedido: vitrine online ou PDV de balcão. */
export const ORDER_ORIGINS = ['online', 'pdv'] as const;
export type OrderOrigin = (typeof ORDER_ORIGINS)[number];

/** Formas de recebimento aceitas no balcão (PDV não fiscal). */
export const POS_PAYMENT_METHODS = [
  'dinheiro',
  'pix',
  'cartao_debito',
  'cartao_credito',
  'outro',
] as const;
export type PosPaymentMethod = (typeof POS_PAYMENT_METHODS)[number];

/** Uma parcela do pagamento do PDV (suporta pagamento dividido). */
@Schema({ _id: false })
export class OrderPayment {
  @Prop({ required: true, enum: POS_PAYMENT_METHODS })
  method: PosPaymentMethod;

  /** Valor alocado a esta forma, em centavos (a soma bate com o total). */
  @Prop({ required: true, min: 0 })
  amount: number;
}
const OrderPaymentSchema = SchemaFactory.createForClass(OrderPayment);

export const FISCAL_STATUSES = [
  'nao_fiscal', 'pendente', 'autorizada', 'rejeitada', 'cancelada',
] as const;
export type FiscalStatus = (typeof FISCAL_STATUSES)[number];

@Schema({ _id: false })
export class OrderFiscal {
  @Prop({ enum: ['nfce', 'nfe'], default: 'nfce' })
  docType: 'nfce' | 'nfe';
  @Prop({ default: '' })
  buyerCnpj: string;
  @Prop({ enum: FISCAL_STATUSES, default: 'nao_fiscal' })
  status: FiscalStatus;
  @Prop({ default: '' }) chave: string;
  @Prop({ default: '' }) numero: string;
  @Prop({ default: '' }) serie: string;
  @Prop({ default: '' }) protocolo: string;
  @Prop({ default: '' }) danfeUrl: string;
  @Prop({ default: '' }) xmlUrl: string;
  @Prop({ default: '' }) providerId: string;
  @Prop({ default: '', maxlength: 500 }) lastError: string;
  @Prop({ type: Date, default: null }) requestedAt: Date | null;
  @Prop({ type: Date, default: null }) authorizedAt: Date | null;
}
const OrderFiscalSchema = SchemaFactory.createForClass(OrderFiscal);

@Schema({ _id: false })
export class DeliveryAddress {
  @Prop({ required: true })
  recipientName: string;

  @Prop({ required: true })
  street: string;

  @Prop({ required: true })
  number: string;

  @Prop({ default: '' })
  complement: string;

  @Prop({ required: true })
  neighborhood: string;

  @Prop({ required: true })
  city: string;

  @Prop({ required: true })
  state: string;

  @Prop({ required: true })
  zipCode: string;

  @Prop({ default: '' })
  deliveryNotes: string;
}
const DeliveryAddressSchema = SchemaFactory.createForClass(DeliveryAddress);

/** Snapshot do ponto de retirada escolhido (imutável no pedido). */
@Schema({ _id: false })
export class PickupSnapshot {
  @Prop({ required: true })
  pointId: string;

  @Prop({ required: true })
  name: string;

  /** Endereço formatado em uma linha, congelado no momento do pedido. */
  @Prop({ required: true })
  address: string;
}
const PickupSnapshotSchema = SchemaFactory.createForClass(PickupSnapshot);

/**
 * Cópia do modelo de cartão no momento da compra. CÓPIA, e não referência:
 * a loja pode trocar a foto ou apagar o modelo amanhã, e a produção de hoje
 * precisa imprimir o que o cliente viu na prévia.
 */
@Schema({ _id: false })
export class GiftCardTemplateSnapshot {
  @Prop({ required: true })
  id: string;

  @Prop({ required: true })
  name: string;

  @Prop({ required: true })
  frontImage: string;

  @Prop({ default: '' })
  backImage: string;

  @Prop({ required: true, enum: GIFT_CARD_FINISHES })
  finish: GiftCardFinish;

  @Prop({ type: GiftCardTextBoxSchema, required: true })
  textBox: GiftCardTextBox;

  @Prop({ required: true })
  inkColor: string;

  @Prop({ required: true })
  widthMm: number;

  @Prop({ required: true })
  heightMm: number;
}
const GiftCardTemplateSnapshotSchema = SchemaFactory.createForClass(
  GiftCardTemplateSnapshot,
);

/** Cartão com mensagem que acompanha as flores (opcional). */
@Schema({ _id: false })
export class GiftCard {
  @Prop({ required: true })
  message: string;

  @Prop({ default: '' })
  from: string;

  @Prop({ default: '' })
  to: string;

  /** Modelo escolhido no checkout. `null` = cartão só com texto (legado). */
  @Prop({ type: GiftCardTemplateSnapshotSchema, default: null })
  template?: GiftCardTemplateSnapshot | null;
}
const GiftCardSchema = SchemaFactory.createForClass(GiftCard);

/**
 * Resposta a um campo extra que a loja ligou (dados do falecido, CNPJ,
 * restrições…). O RÓTULO é copiado junto com o valor, e não referenciado:
 * mesma razão do `unitCost` congelado no item — a loja pode desligar o campo
 * amanhã, e o pedido de hoje precisa continuar legível na tela de detalhe.
 */
@Schema({ _id: false })
export class OrderExtraField {
  @Prop({ required: true, maxlength: 60 })
  key: string;

  @Prop({ required: true, maxlength: 120 })
  label: string;

  @Prop({ required: true, maxlength: 500 })
  value: string;
}
const OrderExtraFieldSchema = SchemaFactory.createForClass(OrderExtraField);

/**
 * Pedido. O total é SEMPRE recalculado no servidor a partir do catálogo.
 * `accessToken` permite a página de sucesso (pública) ler o pedido sem expor
 * o id; `customerId` vincula o pedido a um cliente logado (login é opcional).
 */
@Schema({ timestamps: { createdAt: true, updatedAt: false }, toJSON: baseToJSON })
export class Order {
  /**
   * Chave gerada pelo checkout web. Parcial/nullable para compatibilidade com
   * integrações antigas; quando presente é única dentro da loja.
   */
  @Prop({ type: String, default: null })
  idempotencyKey: string | null;

  @Prop({
    required: true,
    enum: ORDER_SNAPSHOT_VERSIONS,
    default: 'legacy',
  })
  snapshotVersion: OrderSnapshotVersion;

  /** Versão da promessa de entrega congelada; null em pedido sem cotação. */
  @Prop({ type: String, default: null })
  promiseSnapshotVersion: string | null;

  /** Cotação de entrega aceita no checkout. Null = pedido sem promessa. */
  @Prop({ type: OrderPromiseSnapshotSchema, default: null })
  promiseSnapshot: OrderPromiseSnapshot | null;

  @Prop({ type: [OrderItemSchema], required: true })
  items: OrderItem[];

  @Prop({ required: true, min: 0 })
  subtotal: number;

  @Prop({ required: true, min: 0 })
  discount: number;

  @Prop({ required: true, min: 0 })
  total: number;

  @Prop({ required: true })
  customerName: string;

  @Prop({ required: true })
  customerPhone: string;

  @Prop({ default: null, type: String })
  customerEmail: string | null;

  @Prop({ required: true, enum: DELIVERY_METHODS, default: 'entrega', index: true })
  deliveryMethod: DeliveryMethod;

  /** Endereço — presente apenas quando `deliveryMethod === 'entrega'`. */
  @Prop({ type: DeliveryAddressSchema, default: null })
  address: DeliveryAddress | null;

  /** Ponto de retirada — presente apenas quando `deliveryMethod === 'retirada'`. */
  @Prop({ type: PickupSnapshotSchema, default: null })
  pickupPoint: PickupSnapshot | null;

  /** Cartão com mensagem (opcional). */
  @Prop({ type: GiftCardSchema, default: null })
  giftCard: GiftCard | null;

  /** Taxa do cartão em centavos (0 quando não há cartão). */
  @Prop({ required: true, min: 0, default: 0 })
  giftCardFee: number;

  /** Respostas dos campos extras da loja, com o rótulo congelado. */
  @Prop({ type: [OrderExtraFieldSchema], default: [] })
  extraFields: OrderExtraField[];

  /** Taxa de entrega em centavos (0 na retirada). */
  @Prop({ required: true, min: 0, default: 0 })
  deliveryFee: number;

  @Prop({ type: String, default: null })
  deliveryDate: string | null;

  /** Janela de horário de entrega (manhã/tarde/noite). Opcional. */
  @Prop({ enum: [...DELIVERY_TIME_WINDOWS, null], default: null, type: String })
  deliveryTimeWindow: DeliveryTimeWindow | null;

  @Prop({ required: true, default: 'pix' })
  paymentMethod: string;

  /** Autorização de substituição escolhida no checkout. */
  @Prop({
    required: true,
    enum: SUBSTITUTION_CHOICES,
    default: 'ask_me',
  })
  substitutionMode: SubstitutionChoice;

  /** Canal de origem: `online` (vitrine) ou `pdv` (venda no balcão). */
  @Prop({ required: true, enum: ORDER_ORIGINS, default: 'online', index: true })
  origin: OrderOrigin;

  /** Operador que registrou a venda no PDV (id do usuário admin). */
  @Prop({ type: String, default: null })
  operatorId: string | null;

  /** Formas de pagamento do PDV (uma ou mais — pagamento dividido). */
  @Prop({ type: [OrderPaymentSchema], default: [] })
  payments: OrderPayment[];

  @Prop({ type: OrderFiscalSchema, default: () => ({ status: 'nao_fiscal', docType: 'nfce' }) })
  fiscal: OrderFiscal;

  /** Sessão de caixa aberta no momento da venda no balcão (null = sem caixa). */
  @Prop({ type: String, default: null, index: true })
  cashSessionId: string | null;

  /**
   * Estado financeiro separado do estado de fulfillment. Webhook de pagamento
   * não pode mover livremente o pedido entre preparo/entrega/cancelamento.
   */
  @Prop({
    required: true,
    enum: PAYMENT_STATUSES,
    default: 'pending',
    index: true,
  })
  paymentStatus: PaymentStatus;

  /** Trilho que efetivamente gerou a instrução de pagamento. */
  @Prop({ type: String, enum: PAYMENT_RAILS, default: null, index: true })
  paymentRail: PaymentRail | null;

  /** Saga retomável entre pedido persistido e instrução Pix disponível. */
  @Prop({
    required: true,
    enum: PAYMENT_INITIALIZATION_STATUSES,
    default: 'pending',
    index: true,
  })
  paymentInitializationStatus: PaymentInitializationStatus;

  @Prop({ required: true, min: 0, default: 0 })
  paymentInitializationAttempts: number;

  @Prop({ type: Date, default: null })
  paymentInitializationLeaseUntil: Date | null;

  @Prop({ type: Date, default: null })
  paymentInitializationNextAttemptAt: Date | null;

  @Prop({ type: String, default: '', maxlength: 500 })
  paymentInitializationLastError: string;

  /** O trilho mudou de MP para Pix direto por política explícita da loja. */
  @Prop({ required: true, default: false, index: true })
  paymentFallbackUsed: boolean;

  /** Divergência que exige ação humana (confirmação, contato ou reembolso). */
  @Prop({
    type: String,
    enum: PAYMENT_RECONCILIATION_ISSUES,
    default: null,
    index: true,
  })
  paymentReconciliationIssue: PaymentReconciliationIssue | null;

  /** ID do pagamento no gateway (ex: payment_id do Mercado Pago). */
  @Prop({ type: String, default: null })
  gatewayPaymentId: string | null;

  /** Última consulta ativa ao gateway feita pela rotina de reconciliação. */
  @Prop({ type: Date, default: null })
  paymentLastCheckedAt: Date | null;

  /** Estado do reembolso integral iniciado pelo cancelamento administrativo. */
  @Prop({
    required: true,
    enum: REFUND_STATUSES,
    default: 'not_required',
    index: true,
  })
  refundStatus: RefundStatus;

  @Prop({ type: String, default: null })
  gatewayRefundId: string | null;

  @Prop({ required: true, min: 0, default: 0 })
  refundAttempts: number;

  @Prop({ type: Date, default: null })
  refundRequestedAt: Date | null;

  @Prop({ type: Date, default: null })
  refundCompletedAt: Date | null;

  /** Lease distribuído: permite retomar uma operação após queda do worker. */
  @Prop({ type: Date, default: null })
  refundLeaseUntil: Date | null;

  @Prop({ type: Date, default: null })
  refundNextAttemptAt: Date | null;

  @Prop({ type: String, default: '', maxlength: 500 })
  refundLastError: string;

  /**
   * Total já reembolsado em centavos (parcial + integral), acumulado. Guarda o
   * teto de novas devoluções: `refundedAmount + novo ≤ total`. O incremento é
   * atômico e condicional no repositório — nunca reembolsa acima do pedido.
   */
  @Prop({ required: true, min: 0, default: 0 })
  refundedAmount: number;

  /** Histórico append-only de devoluções e substituições pós-venda. */
  @Prop({ type: [OrderResolutionSchema], default: [] })
  resolutions: OrderResolution[];

  /** Rodadas de aprovação do buquê pronto; a última é a vigente. */
  @Prop({ type: [BouquetPreviewSchema], default: [] })
  bouquetPreviews: BouquetPreview[];

  @Prop({ required: true, enum: ORDER_STATUSES, default: 'pendente', index: true })
  status: OrderStatus;

  @Prop({ required: true, index: true })
  accessToken: string;

  /** Capability pública expira; conta autenticada/admin continua acessando. */
  @Prop({ type: Date, required: true, default: () => new Date(Date.now() + 90 * 24 * 60 * 60 * 1000) })
  publicAccessExpiresAt: Date;

  /** Quando enviamos o lembrete de pagamento (recuperação). null = não enviado. */
  @Prop({ type: Date, default: null })
  recoveryEmailSentAt: Date | null;

  /**
   * Momento da entrega. Carimbado pela transição para `entregue` — e não
   * derivado de `updatedAt`, que qualquer edição posterior moveria. É a
   * âncora do acúmulo de fidelidade e do convite para avaliar.
   */
  @Prop({ type: Date, default: null, index: true })
  deliveredAt: Date | null;

  /** Quando o convite para avaliar foi enviado. null = ainda não. */
  @Prop({ type: Date, default: null })
  reviewInviteSentAt: Date | null;

  /** BR Code PIX ("copia e cola") com o valor do pedido embutido. */
  @Prop({ default: '' })
  pixCode: string;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Customer', default: null, index: true })
  customerId: Types.ObjectId | null;

  // ——— Fidelidade ———

  /** Carteira que este pedido movimenta (ver `LoyaltyAccount`). */
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'LoyaltyAccount',
    default: null,
    index: true,
  })
  loyaltyAccountId: Types.ObjectId | null;

  /** Desconto automático do nível do cliente, em centavos. */
  @Prop({ required: true, min: 0, default: 0 })
  tierDiscount: number;

  /** Saldo de cashback consumido neste pedido, em centavos. */
  @Prop({ required: true, min: 0, default: 0 })
  cashbackUsed: number;

  /**
   * Guardião de "acumula uma vez só". O crédito de pontos/cashback é
   * disparado por um evento que pode chegar repetido (retry da outbox, webhook
   * duplicado, operador reabrindo o pedido); quem consegue gravar esta data
   * numa escrita condicional é quem credita. A `dedupeKey` do razão é a
   * segunda barreira, não a primeira.
   */
  @Prop({ type: Date, default: null })
  loyaltyAccruedAt: Date | null;

  /** Quando o acúmulo foi estornado pelo cancelamento. */
  @Prop({ type: Date, default: null })
  loyaltyReversedAt: Date | null;

  /**
   * Quando o titular exerceu exclusão/anonimização (LGPD). O pedido permanece
   * para obrigações fiscais/contábeis, mas sem nome, contato, endereço e
   * cartão de mensagem.
   */
  @Prop({ type: Date, default: null })
  privacyErasedAt: Date | null;

  // Preenchido por timestamps: true (sem @Prop); declarado para tipagem.
  createdAt: Date;
}

export const OrderSchema = SchemaFactory.createForClass(Order);
tenantScoped(OrderSchema);
OrderSchema.index({ tenantId: 1, createdAt: -1 });
OrderSchema.index({ tenantId: 1, status: 1, createdAt: -1 });
OrderSchema.index({ tenantId: 1, paymentStatus: 1, paymentLastCheckedAt: 1 });
// Varredura de prazo da aprovação do buquê: só pedidos com rodada aberta.
OrderSchema.index(
  { tenantId: 1, 'bouquetPreviews.expiresAt': 1 },
  { partialFilterExpression: { 'bouquetPreviews.state': 'awaiting' } },
);
OrderSchema.index({
  tenantId: 1,
  paymentInitializationStatus: 1,
  paymentInitializationNextAttemptAt: 1,
  paymentInitializationLeaseUntil: 1,
});
OrderSchema.index({
  tenantId: 1,
  refundStatus: 1,
  refundNextAttemptAt: 1,
  refundLeaseUntil: 1,
});
OrderSchema.index(
  { tenantId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: 'string' } },
  },
);
