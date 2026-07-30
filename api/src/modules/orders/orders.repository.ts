import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, FilterQuery, Model, Types } from 'mongoose';
import { SAFETY_LIST_LIMIT } from 'src/common/collection-limits';
import { SKIP_TENANT_SCOPE } from 'src/common/tenant-scope.plugin';
import { ApiEntity, toApiEntity } from 'src/common/schema.helpers';
import {
  Order,
  OrderDocument,
  OrderStatus,
  PaymentRail,
  PaymentReconciliationIssue,
  PaymentStatus,
} from './schemas/order.schema';

/** Escapa caracteres especiais para uso seguro em RegExp. */
function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

@Injectable()
export class OrdersRepository {
  constructor(
    @InjectModel(Order.name) private readonly model: Model<OrderDocument>,
  ) {}

  async create(
    data: Partial<Order>,
    session?: ClientSession,
  ): Promise<OrderDocument> {
    // `create` com sessão exige a forma de array — a sobrecarga de documento
    // único do Mongoose ignora o segundo argumento.
    const [order] = await this.model.create([data], { session });
    return order;
  }

  /**
   * Pedidos "abandonados": criados antes de `cutoff`, ainda não pagos, com
   * e-mail do cliente e sem lembrete enviado. Roda no contexto do tenant.
   */
  findAbandonedUnpaid(cutoff: Date): Promise<OrderDocument[]> {
    return this.model
      .find({
        paymentStatus: 'pending',
        recoveryEmailSentAt: null,
        customerEmail: { $nin: [null, ''] },
        createdAt: { $lte: cutoff },
      })
      .sort({ createdAt: 1 })
      .limit(SAFETY_LIST_LIMIT)
      .exec();
  }

  async markRecoverySent(id: string): Promise<void> {
    await this.model
      .updateOne({ _id: id }, { $set: { recoveryEmailSentAt: new Date() } })
      .exec();
  }

  findAll(): Promise<OrderDocument[]> {
    return this.model
      .find()
      .sort({ createdAt: -1 })
      .limit(SAFETY_LIST_LIMIT)
      .exec();
  }

  /**
   * Cursor de exportação: o Mongo entrega um pedido por vez e a projeção evita
   * carregar campos financeiros/operacionais que não pertencem ao CSV.
   */
  streamForExport(tenantId: string): AsyncIterable<OrderDocument> {
    return this.model
      // O cursor sobrevive à request/AsyncLocalStorage. O tenant é capturado
      // do contexto pelo service e fixado aqui antes de abrir o stream.
      .find({ tenantId: new Types.ObjectId(tenantId) })
      .setOptions({ [SKIP_TENANT_SCOPE]: true })
      .select(
        [
          'createdAt',
          'customerName',
          'customerEmail',
          'customerPhone',
          'deliveryMethod',
          'paymentMethod',
          'status',
          'subtotal',
          'discount',
          'deliveryFee',
          'giftCardFee',
          'total',
          'items.name',
          'items.quantity',
        ].join(' '),
      )
      .sort({ createdAt: -1, _id: -1 })
      .cursor();
  }

  /** Filtros da listagem admin de pedidos. */
  async findAllPaginated(
    filter: {
      page?: number;
      limit?: number;
      status?: OrderStatus;
      search?: string;
      minTotal?: number;
      maxTotal?: number;
    },
  ): Promise<{ items: ApiEntity<Order>[]; total: number }> {
    const { page = 1, limit = 20, status, search, minTotal, maxTotal } = filter;
    const query: FilterQuery<OrderDocument> = {};
    if (status) query.status = status;
    if (search?.trim()) {
      const rx = new RegExp(escapeRegex(search.trim()), 'i');
      query.$or = [{ customerName: rx }, { customerPhone: rx }];
    }
    if (minTotal != null || maxTotal != null) {
      query.total = {};
      if (minTotal != null) query.total.$gte = minTotal;
      if (maxTotal != null) query.total.$lte = maxTotal;
    }

    const [documents, total] = await Promise.all([
      this.model
        .find(query)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      this.model.countDocuments(query),
    ]);
    return { items: documents.map(toApiEntity), total };
  }

  findById(
    id: string,
    session?: ClientSession,
  ): Promise<OrderDocument | null> {
    return this.model.findById(id).session(session ?? null).exec();
  }

  findByCustomer(customerId: string): Promise<OrderDocument[]> {
    return this.model
      .find({ customerId: new Types.ObjectId(customerId) })
      .sort({ createdAt: -1 })
      .limit(SAFETY_LIST_LIMIT)
      .exec();
  }

  async findByCustomerPaginated(
    customerId: string,
    page = 1,
    limit = 20,
  ): Promise<{ items: ApiEntity<Order>[]; total: number }> {
    const query = { customerId: new Types.ObjectId(customerId) };
    const [documents, total] = await Promise.all([
      this.model
        .find(query)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      this.model.countDocuments(query),
    ]);
    return { items: documents.map(toApiEntity), total };
  }

  /**
   * Compara-e-troca do status. Retorna o documento ANTERIOR quando a transição
   * venceu a corrida, ou null quando outro processo já mudou o estado.
   */
  transitionStatus(
    id: string,
    from: OrderStatus[],
    status: OrderStatus,
    session?: ClientSession,
  ): Promise<OrderDocument | null> {
    const filter: FilterQuery<OrderDocument> = {
      _id: id,
      status: { $in: from },
    };
    if (status !== 'cancelado') {
      // Uma solicitação de cancelamento financeiro bloqueia o avanço do
      // fulfillment até o reembolso ser resolvido.
      filter.$or = [
        { refundStatus: 'not_required' },
        { refundStatus: { $exists: false } },
      ];
    }
    return this.model
      .findOneAndUpdate(
        filter,
        { $set: { status } },
        { new: false, session },
      )
      .exec();
  }

  findByGatewayPaymentId(gatewayPaymentId: string): Promise<OrderDocument | null> {
    return this.model.findOne({ gatewayPaymentId }).exec();
  }

  findByIdempotencyKey(key: string): Promise<OrderDocument | null> {
    return this.model.findOne({ idempotencyKey: key }).exec();
  }

  /** Toma a saga de criação da cobrança com lease entre múltiplas instâncias. */
  claimPaymentInitialization(
    id: string,
    leaseUntil: Date,
    force = false,
  ): Promise<OrderDocument | null> {
    const now = new Date();
    const due = force
      ? []
      : [
          {
            $or: [
              { paymentInitializationNextAttemptAt: null },
              { paymentInitializationNextAttemptAt: { $exists: false } },
              { paymentInitializationNextAttemptAt: { $lte: now } },
            ],
          },
        ];
    return this.model
      .findOneAndUpdate(
        {
          _id: id,
          $and: [
            {
              $or: [
                { paymentInitializationStatus: 'pending' },
                { paymentInitializationStatus: 'failed' },
                { paymentInitializationStatus: { $exists: false } },
                {
                  paymentInitializationStatus: 'processing',
                  paymentInitializationLeaseUntil: { $lte: now },
                },
              ],
            },
            {
              $or: [
                { pixCode: '' },
                { pixCode: null },
                { pixCode: { $exists: false } },
              ],
            },
            {
              $or: [
                { gatewayPaymentId: null },
                { gatewayPaymentId: '' },
                { gatewayPaymentId: { $exists: false } },
              ],
            },
            ...due,
          ],
        },
        {
          $set: {
            paymentInitializationStatus: 'processing',
            paymentInitializationLeaseUntil: leaseUntil,
            paymentInitializationNextAttemptAt: null,
          },
          $inc: { paymentInitializationAttempts: 1 },
        },
        { new: true },
      )
      .exec();
  }

  completePaymentInitialization(
    id: string,
    input: {
      pixCode: string;
      gatewayPaymentId: string | null;
      paymentRail: PaymentRail;
      fallbackUsed: boolean;
      fallbackReason?: string;
    },
  ): Promise<OrderDocument | null> {
    return this.model
      .findOneAndUpdate(
        { _id: id, paymentInitializationStatus: 'processing' },
        {
          $set: {
            pixCode: input.pixCode,
            gatewayPaymentId: input.gatewayPaymentId,
            paymentRail: input.paymentRail,
            paymentFallbackUsed: input.fallbackUsed,
            paymentInitializationStatus: 'ready',
            paymentInitializationLeaseUntil: null,
            paymentInitializationNextAttemptAt: null,
            paymentInitializationLastError: input.fallbackReason ?? '',
            paymentReconciliationIssue: null,
          },
        },
        { new: true },
      )
      .exec();
  }

  failPaymentInitialization(
    id: string,
    message: string,
    nextAttemptAt: Date,
  ): Promise<OrderDocument | null> {
    return this.model
      .findOneAndUpdate(
        { _id: id, paymentInitializationStatus: 'processing' },
        {
          $set: {
            paymentInitializationStatus: 'failed',
            paymentInitializationLeaseUntil: null,
            paymentInitializationNextAttemptAt: nextAttemptAt,
            paymentInitializationLastError: message,
            paymentReconciliationIssue: 'payment_initialization_failed',
          },
        },
        { new: true },
      )
      .exec();
  }

  /** Inicializações interrompidas ou falhas cujo backoff venceu. */
  findPaymentInitializationsDue(limit = 25): Promise<OrderDocument[]> {
    const now = new Date();
    const stalePending = new Date(now.getTime() - 30_000);
    return this.model
      .find({
        $or: [
          {
            paymentInitializationStatus: 'pending',
            createdAt: { $lte: stalePending },
          },
          {
            paymentInitializationStatus: 'failed',
            paymentInitializationNextAttemptAt: { $lte: now },
          },
          {
            paymentInitializationStatus: 'processing',
            paymentInitializationLeaseUntil: { $lte: now },
          },
        ],
      })
      .sort({ paymentInitializationNextAttemptAt: 1, createdAt: 1 })
      .limit(limit)
      .exec();
  }

  /**
   * Pagamentos que continuam pendentes e não foram consultados recentemente.
   * Aguarda dois minutos após a criação para privilegiar o webhook normal.
   */
  findPaymentsDueForReconciliation(limit = 50): Promise<OrderDocument[]> {
    const now = Date.now();
    const createdBefore = new Date(now - 2 * 60_000);
    const checkedBefore = new Date(now - 10 * 60_000);

    return this.model
      .find({
        // `$ne: null` sozinho também aceita campo ausente e faria pedidos
        // legados sem gateway ocuparem o lote para sempre.
        gatewayPaymentId: { $type: 'string', $ne: '' },
        createdAt: { $lte: createdBefore },
        $and: [
          {
            $or: [
              { paymentStatus: 'pending' },
              { paymentStatus: { $exists: false } },
            ],
          },
          {
            $or: [
              { paymentLastCheckedAt: null },
              { paymentLastCheckedAt: { $exists: false } },
              { paymentLastCheckedAt: { $lte: checkedBefore } },
            ],
          },
        ],
      })
      .sort({ paymentLastCheckedAt: 1, createdAt: 1 })
      .limit(limit)
      .exec();
  }

  markPaymentChecked(
    id: string,
    checkedAt: Date,
  ): Promise<OrderDocument | null> {
    return this.model
      .findByIdAndUpdate(
        id,
        { $set: { paymentLastCheckedAt: checkedAt } },
        { new: true },
      )
      .exec();
  }

  /** Reserva uma tentativa de reembolso com lease distribuído. */
  claimRefund(
    id: string,
    leaseUntil: Date,
  ): Promise<OrderDocument | null> {
    const now = new Date();
    return this.model
      .findOneAndUpdate(
        {
          _id: id,
          paymentStatus: 'approved',
          gatewayPaymentId: { $type: 'string', $ne: '' },
          status: {
            $in: [
              'pendente',
              'confirmado',
              'em_preparo',
              'em_entrega',
              'cancelado',
            ],
          },
          $or: [
            { refundStatus: 'not_required' },
            { refundStatus: 'failed' },
            { refundStatus: { $exists: false } },
            { refundStatus: 'processing', refundLeaseUntil: { $lte: now } },
          ],
        },
        {
          $set: {
            refundStatus: 'processing',
            refundRequestedAt: now,
            refundLeaseUntil: leaseUntil,
            refundNextAttemptAt: null,
            refundLastError: '',
          },
          $inc: { refundAttempts: 1 },
        },
        { new: true },
      )
      .exec();
  }

  completeRefund(
    id: string,
    gatewayRefundId: string,
  ): Promise<OrderDocument | null> {
    return this.model
      .findOneAndUpdate(
        { _id: id, refundStatus: 'processing' },
        {
          $set: {
            refundStatus: 'refunded',
            gatewayRefundId,
            refundCompletedAt: new Date(),
            refundLeaseUntil: null,
            refundNextAttemptAt: null,
            refundLastError: '',
            paymentReconciliationIssue: null,
          },
        },
        { new: true },
      )
      .exec();
  }

  failRefund(
    id: string,
    message: string,
    nextAttemptAt: Date,
  ): Promise<OrderDocument | null> {
    return this.model
      .findOneAndUpdate(
        { _id: id, refundStatus: 'processing' },
        {
          $set: {
            refundStatus: 'failed',
            refundLeaseUntil: null,
            refundNextAttemptAt: nextAttemptAt,
            refundLastError: message,
            paymentReconciliationIssue: 'refund_failed',
          },
        },
        { new: true },
      )
      .exec();
  }

  /**
   * Reserva atômica de valor a reembolsar (devolução parcial). O `$expr` no
   * filtro garante que a soma nunca ultrapasse o total do pedido, mesmo com
   * dois operadores reembolsando ao mesmo tempo — o segundo cai fora e recebe
   * 409. Só depois disso o gateway é chamado.
   */
  reserveRefundAmount(id: string, amount: number): Promise<OrderDocument | null> {
    return this.model
      .findOneAndUpdate(
        {
          _id: id,
          $expr: { $lte: [{ $add: ['$refundedAmount', amount] }, '$total'] },
        },
        { $inc: { refundedAmount: amount } },
        { new: true },
      )
      .exec();
  }

  /** Desfaz a reserva quando o gateway recusa o reembolso (rollback). */
  async releaseRefundAmount(id: string, amount: number): Promise<void> {
    await this.model
      .updateOne({ _id: id }, { $inc: { refundedAmount: -amount } })
      .exec();
  }

  /** Anexa uma resolução (devolução/substituição) ao histórico append-only. */
  pushResolution(
    id: string,
    resolution: Record<string, unknown>,
  ): Promise<OrderDocument | null> {
    return this.model
      .findByIdAndUpdate(id, { $push: { resolutions: resolution } }, { new: true })
      .exec();
  }

  /** Operações financeiras interrompidas que o worker pode retomar. */
  findRefundsDueForRecovery(limit = 25): Promise<OrderDocument[]> {
    const now = new Date();
    const cancellable = [
      'pendente',
      'confirmado',
      'em_preparo',
      'em_entrega',
    ];
    return this.model
      .find({
        paymentStatus: 'approved',
        gatewayPaymentId: { $type: 'string', $ne: '' },
        $or: [
          { refundStatus: 'processing', refundLeaseUntil: { $lte: now } },
          { refundStatus: 'failed', refundNextAttemptAt: { $lte: now } },
          { refundStatus: 'refunded', status: { $in: cancellable } },
          {
            status: 'cancelado',
            paymentReconciliationIssue: 'approved_after_order_cancelled',
            $or: [
              { refundStatus: 'not_required' },
              { refundStatus: { $exists: false } },
            ],
          },
        ],
      })
      .sort({ refundNextAttemptAt: 1, refundRequestedAt: 1 })
      .limit(limit)
      .exec();
  }

  markRefundUnavailable(
    id: string,
    message: string,
  ): Promise<OrderDocument | null> {
    return this.model
      .findByIdAndUpdate(
        id,
        {
          $set: {
            refundStatus: 'failed',
            refundLastError: message,
            paymentReconciliationIssue: 'refund_failed',
          },
          $inc: { refundAttempts: 1 },
        },
        { new: true },
      )
      .exec();
  }

  /** Busca pelo token público — é o `external_reference` enviado ao gateway. */
  findByAccessToken(
    accessToken: string,
    session?: ClientSession,
  ): Promise<OrderDocument | null> {
    return this.model
      .findOne({ accessToken })
      .session(session ?? null)
      .exec();
  }

  /**
   * Aplica uma transição financeira uma única vez. Estados terminais não são
   * sobrescritos por webhooks atrasados ou concorrentes.
   */
  transitionPaymentStatus(
    id: string,
    from: PaymentStatus[],
    paymentStatus: PaymentStatus,
    gatewayPaymentId: string,
    session?: ClientSession,
  ): Promise<OrderDocument | null> {
    return this.model
      .findOneAndUpdate(
        {
          _id: id,
          $or: [
            { paymentStatus: { $in: from } },
            // Compatibilidade com pedidos anteriores à criação do campo.
            ...(from.includes('pending')
              ? [{ paymentStatus: { $exists: false } }]
              : []),
          ],
        },
        { $set: { paymentStatus, gatewayPaymentId } },
        { new: false, session },
      )
      .exec();
  }

  markPaymentReconciliationIssue(
    id: string,
    issue: PaymentReconciliationIssue,
    session?: ClientSession,
  ): Promise<OrderDocument | null> {
    return this.model
      .findByIdAndUpdate(
        id,
        { $set: { paymentReconciliationIssue: issue } },
        { new: true, session },
      )
      .exec();
  }
}
