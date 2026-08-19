import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, FilterQuery, Model } from 'mongoose';
import {
  Order,
  OrderDocument,
  OrderStatus,
  PaymentReconciliationIssue,
  PaymentStatus,
} from './schemas/order.schema';

/** Criação e transições atômicas gerais do agregado pedido. */
@Injectable()
export class OrderWriteRepository {
  constructor(
    @InjectModel(Order.name) private readonly model: Model<OrderDocument>,
  ) {}

  async create(data: Partial<Order>, session?: ClientSession): Promise<OrderDocument> {
    const [order] = await this.model.create([data], { session });
    return order;
  }

  async markRecoverySent(id: string): Promise<void> {
    await this.model
      .updateOne({ _id: id }, { $set: { recoveryEmailSentAt: new Date() } })
      .exec();
  }

  transitionStatus(
    id: string,
    from: OrderStatus[],
    status: OrderStatus,
    session?: ClientSession,
  ): Promise<OrderDocument | null> {
    const filter: FilterQuery<OrderDocument> = { _id: id, status: { $in: from } };
    if (status !== 'cancelado') {
      filter.$or = [
        { refundStatus: 'not_required' },
        { refundStatus: { $exists: false } },
      ];
    }
    // `deliveredAt` é carimbado aqui, na única escrita que muda o status para
    // `entregue`. Derivar a data de entrega de `updatedAt` faria uma correção
    // de endereço meses depois reabrir o prazo de avaliação e o acúmulo.
    const update =
      status === 'entregue'
        ? { $set: { status, deliveredAt: new Date() } }
        : { $set: { status } };
    return this.model
      .findOneAndUpdate(filter, update, { new: false, session })
      .exec();
  }

  /**
   * Pedidos entregues há mais de `cutoff` que ainda não receberam o convite
   * para avaliar. Só com e-mail — sem canal, não há convite.
   */
  findAwaitingReviewInvite(cutoff: Date, limit = 100): Promise<OrderDocument[]> {
    return this.model
      .find({
        status: 'entregue',
        deliveredAt: { $ne: null, $lte: cutoff },
        reviewInviteSentAt: null,
        customerEmail: { $nin: [null, ''] },
        privacyErasedAt: null,
      })
      .sort({ deliveredAt: 1 })
      .limit(limit)
      .exec();
  }

  async markReviewInviteSent(id: string): Promise<void> {
    await this.model
      .updateOne({ _id: id }, { $set: { reviewInviteSentAt: new Date() } })
      .exec();
  }

  /** Pedidos entregues cujo acúmulo de fidelidade ainda não foi processado. */
  findAwaitingLoyaltyAccrual(limit = 100): Promise<OrderDocument[]> {
    return this.model
      .find({
        status: 'entregue',
        loyaltyAccruedAt: null,
        customerEmail: { $nin: [null, ''] },
      })
      .sort({ deliveredAt: 1 })
      .limit(limit)
      .exec();
  }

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

  /** Congela a promessa de entrega aceita no pedido recém-criado. */
  attachPromiseSnapshot(
    id: string,
    snapshot: Record<string, unknown>,
    session?: ClientSession,
  ): Promise<OrderDocument | null> {
    return this.model
      .findByIdAndUpdate(
        id,
        {
          $set: {
            promiseSnapshot: snapshot,
            promiseSnapshotVersion: 'delivery-promise/v1',
          },
        },
        { new: true, session },
      )
      .exec();
  }

  /**
   * CAS financeiro da confirmação manual (D-010). Não escreve referência de
   * gateway: PIX da própria loja não tem pagamento no provedor, e carimbar o
   * campo faria a saga de reembolso tentar estornar uma cobrança inexistente.
   */
  confirmPaymentManually(
    id: string,
    session?: ClientSession,
  ): Promise<OrderDocument | null> {
    return this.model
      .findOneAndUpdate(
        {
          _id: id,
          $or: [
            { paymentStatus: 'pending' },
            { paymentStatus: { $exists: false } },
          ],
        },
        { $set: { paymentStatus: 'approved' } },
        { new: false, session },
      )
      .exec();
  }

  /**
   * Reivindica o direito de acumular fidelidade para este pedido. A escrita é
   * condicional em `loyaltyAccruedAt: null`, então apenas UM chamador recebe
   * `true` por pedido — mesmo com duas réplicas drenando a outbox ao mesmo
   * tempo. Quem receber `false` já teve o crédito feito por outro.
   */
  async claimLoyaltyAccrual(id: string, session?: ClientSession): Promise<boolean> {
    const result = await this.model
      .updateOne(
        { _id: id, loyaltyAccruedAt: null },
        { $set: { loyaltyAccruedAt: new Date() } },
        { session },
      )
      .exec();
    return result.modifiedCount === 1;
  }

  /**
   * Devolve o direito de acumular quando o crédito falha no meio. Sem isto,
   * uma indisponibilidade momentânea queimaria o pedido para sempre e o
   * cliente jamais receberia o cashback daquela compra.
   */
  async releaseLoyaltyAccrual(id: string): Promise<void> {
    await this.model
      .updateOne({ _id: id }, { $set: { loyaltyAccruedAt: null } })
      .exec();
  }

  /** Mesma ideia para o estorno: um cancelamento só reverte uma vez. */
  async claimLoyaltyReversal(id: string, session?: ClientSession): Promise<boolean> {
    const result = await this.model
      .updateOne(
        { _id: id, loyaltyReversedAt: null },
        { $set: { loyaltyReversedAt: new Date() } },
        { session },
      )
      .exec();
    return result.modifiedCount === 1;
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
