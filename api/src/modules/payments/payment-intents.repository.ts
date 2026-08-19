import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model } from 'mongoose';
import {
  PaymentIntent,
  PaymentIntentDocument,
  PaymentIntentRail,
} from './schemas/payment-intent.schema';

export interface OpenPaymentIntentInput {
  orderId: string;
  idempotencyKey: string;
  amount: number;
  currency: string;
}

@Injectable()
export class PaymentIntentsRepository {
  constructor(
    @InjectModel(PaymentIntent.name)
    private readonly model: Model<PaymentIntentDocument>,
  ) {}

  /**
   * Abre a intenção uma única vez. O upsert pela `idempotencyKey` faz o replay
   * do checkout (retry do navegador, corrida entre instâncias) devolver o
   * mesmo agregado em vez de criar um segundo fato financeiro.
   */
  async open(
    input: OpenPaymentIntentInput,
    session?: ClientSession,
  ): Promise<{ intent: PaymentIntentDocument; created: boolean }> {
    const existing = await this.findByIdempotencyKey(
      input.idempotencyKey,
      session,
    );
    if (existing) return { intent: existing, created: false };

    try {
      const [intent] = await this.model.create(
        [
          {
            orderId: input.orderId,
            idempotencyKey: input.idempotencyKey,
            status: 'requires_action',
            amount: input.amount,
            currency: input.currency,
          },
        ],
        { session },
      );
      return { intent, created: true };
    } catch (err) {
      if ((err as { code?: number }).code !== 11000) throw err;
      const raced = await this.findByIdempotencyKey(
        input.idempotencyKey,
        session,
      );
      if (!raced) throw err;
      return { intent: raced, created: false };
    }
  }

  findByIdempotencyKey(
    idempotencyKey: string,
    session?: ClientSession,
  ): Promise<PaymentIntentDocument | null> {
    const query = this.model.findOne({ idempotencyKey });
    if (session) query.session(session);
    return query.exec();
  }

  findById(id: string): Promise<PaymentIntentDocument | null> {
    return this.model.findById(id).exec();
  }

  findByOrderId(
    orderId: string,
    session?: ClientSession,
  ): Promise<PaymentIntentDocument | null> {
    const query = this.model.findOne({ orderId });
    if (session) query.session(session);
    return query.exec();
  }

  /**
   * Intenções que ainda não chegaram a um desfecho e já passaram do tempo
   * normal de espera. A janela superior evita que uma divergência antiga
   * ocupe o lote para sempre.
   */
  findUnsettledBetween(
    from: Date,
    to: Date,
    limit: number,
  ): Promise<PaymentIntentDocument[]> {
    return this.model
      .find({
        status: { $in: ['requires_action', 'pending'] },
        createdAt: { $gte: from, $lte: to },
      })
      .sort({ createdAt: 1 })
      .limit(limit)
      .exec();
  }

  /**
   * PIX da própria loja sem confirmação dentro da janela em que ainda faz
   * sentido cobrar ação humana: velho o bastante para o dinheiro já ter caído,
   * novo o bastante para não ser apenas um carrinho abandonado.
   */
  findAwaitingManualConfirmation(
    from: Date,
    to: Date,
    limit: number,
  ): Promise<PaymentIntentDocument[]> {
    return this.model
      .find({
        rail: 'pix_offline',
        status: { $in: ['requires_action', 'pending'] },
        createdAt: { $gte: from, $lte: to },
      })
      .sort({ createdAt: 1 })
      .limit(limit)
      .exec();
  }

  /** Instrução de cobrança criada: a intenção deixa de exigir ação. */
  markInitialized(
    id: string,
    rail: PaymentIntentRail,
    providerPaymentId: string | null,
  ): Promise<PaymentIntentDocument | null> {
    return this.model
      .findOneAndUpdate(
        { _id: id, status: { $in: ['requires_action', 'pending'] } },
        { $set: { status: 'pending', rail, providerPaymentId } },
        { new: true },
      )
      .exec();
  }

  /** Soma a cobrança confirmada. Estado terminal negativo não é sobrescrito. */
  addPaidAmount(
    id: string,
    amount: number,
    paidAt: Date,
    session?: ClientSession,
  ): Promise<PaymentIntentDocument | null> {
    const query = this.model.findOneAndUpdate(
      {
        _id: id,
        status: { $in: ['requires_action', 'pending', 'authorized', 'paid'] },
      },
      { $inc: { paidAmount: amount }, $set: { status: 'paid', paidAt } },
      { new: true },
    );
    if (session) query.session(session);
    return query.exec();
  }

  /** Recusa/cancelamento do provedor. Um pagamento já pago não regride. */
  markTerminal(
    id: string,
    status: 'failed' | 'cancelled',
    session?: ClientSession,
  ): Promise<PaymentIntentDocument | null> {
    const query = this.model.findOneAndUpdate(
      {
        _id: id,
        status: { $in: ['requires_action', 'pending', 'authorized'] },
      },
      { $set: { status } },
      { new: true },
    );
    if (session) query.session(session);
    return query.exec();
  }

  /**
   * Soma a devolução concluída: o `$expr` garante `refund <= paid` mesmo com
   * dois operadores devolvendo ao mesmo tempo.
   */
  addRefundedAmount(
    id: string,
    amount: number,
  ): Promise<PaymentIntentDocument | null> {
    return this.model
      .findOneAndUpdate(
        {
          _id: id,
          status: { $in: ['paid', 'refunded'] },
          $expr: { $lte: [{ $add: ['$refundedAmount', amount] }, '$paidAmount'] },
        },
        { $inc: { refundedAmount: amount } },
        { new: true },
      )
      .exec();
  }

  /** Devolução integral confirmada fecha a intenção. */
  markRefunded(id: string): Promise<PaymentIntentDocument | null> {
    return this.model
      .findOneAndUpdate(
        {
          _id: id,
          status: 'paid',
          $expr: { $gte: ['$refundedAmount', '$paidAmount'] },
        },
        { $set: { status: 'refunded' } },
        { new: true },
      )
      .exec();
  }
}
