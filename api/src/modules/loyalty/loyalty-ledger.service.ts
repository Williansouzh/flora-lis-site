import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model, Types } from 'mongoose';
import { ApiEntity, toApiEntity } from 'src/common/schema.helpers';
import {
  LoyaltyAccount,
  LoyaltyAccountDocument,
} from './schemas/loyalty-account.schema';
import {
  LoyaltyEntry,
  LoyaltyEntryDocument,
  type LoyaltyKind,
  type LoyaltyReason,
  type LoyaltySourceType,
} from './schemas/loyalty-entry.schema';

/** Quantos lotes abertos uma conta pode ter antes de o FIFO ficar caro. */
const MAX_OPEN_LOTS = 500;

export interface CreditInput {
  accountId: Types.ObjectId | string;
  kind: LoyaltyKind;
  /** Valor positivo. Pontos são inteiros; cashback em centavos. */
  amount: number;
  reason: LoyaltyReason;
  sourceType: LoyaltySourceType;
  sourceId?: string;
  /** Chave de exatamente-uma-vez. Deve ser derivada do fato, não do relógio. */
  dedupeKey: string;
  expiresAt?: Date | null;
  description?: string;
}

export interface DebitInput {
  accountId: Types.ObjectId | string;
  kind: LoyaltyKind;
  amount: number;
  reason: LoyaltyReason;
  sourceType: LoyaltySourceType;
  sourceId?: string;
  dedupeKey: string;
  description?: string;
}

const BALANCE_FIELD: Record<LoyaltyKind, 'pointsBalance' | 'cashbackBalance'> = {
  points: 'pointsBalance',
  cashback: 'cashbackBalance',
};

/**
 * Escrituração de pontos e cashback.
 *
 * Três invariantes, e todo o resto é consequência delas:
 *
 *  1. **Append-only.** Nada é editado; correção é entrada nova de sinal oposto.
 *  2. **Exatamente uma vez.** Toda operação carrega uma `dedupeKey` derivada do
 *     fato que a originou (`cashback:earn:<orderId>`), não de um UUID novo. O
 *     índice único garante que o retry da outbox, o webhook repetido do Mercado
 *     Pago e o duplo clique convirjam para o mesmo saldo.
 *  3. **Saldo é derivado.** `LoyaltyAccount.*Balance` é cache escrito na MESMA
 *     sessão da entrada; `reconcile()` recalcula pelo razão e é a autoridade
 *     em caso de divergência.
 *
 * O consumo é FIFO **pelo vencimento**, não pela data de criação: o cliente
 * gasta primeiro o lote que vai expirar antes, e nunca perde saldo que poderia
 * ter usado.
 */
@Injectable()
export class LoyaltyLedgerService {
  private readonly logger = new Logger(LoyaltyLedgerService.name);

  constructor(
    @InjectModel(LoyaltyEntry.name)
    private readonly entries: Model<LoyaltyEntryDocument>,
    @InjectModel(LoyaltyAccount.name)
    private readonly accounts: Model<LoyaltyAccountDocument>,
  ) {}

  /**
   * Credita um lote. Devolve `null` quando a `dedupeKey` já existe — a segunda
   * chamada não é erro, é a mesma verdade chegando de novo.
   */
  async credit(
    input: CreditInput,
    session?: ClientSession,
  ): Promise<LoyaltyEntryDocument | null> {
    const amount = Math.floor(input.amount);
    if (amount <= 0) return null;

    /*
     * Pré-checagem em vez de "tentar e capturar E11000": dentro de uma
     * transação, o erro de chave duplicada ABORTA a transação inteira, então
     * capturá-lo não permitiria continuar. Duas transações concorrentes com a
     * mesma chave ainda colidem — a perdedora aborta, o `withTransaction`
     * repete, e o retry encontra a entrada aqui.
     */
    const existing = await this.entries
      .findOne({ dedupeKey: input.dedupeKey })
      .session(session ?? null)
      .exec();
    if (existing) return null;

    const [entry] = await this.entries.create(
      [
        {
          accountId: new Types.ObjectId(String(input.accountId)),
          kind: input.kind,
          amount,
          reason: input.reason,
          sourceType: input.sourceType,
          sourceId: input.sourceId ?? '',
          dedupeKey: input.dedupeKey,
          remaining: amount,
          expiresAt: input.expiresAt ?? null,
          description: input.description ?? '',
        },
      ],
      { session },
    );

    await this.accounts
      .updateOne(
        { _id: input.accountId },
        {
          $inc: { [BALANCE_FIELD[input.kind]]: amount },
          $set: { lastActivityAt: new Date() },
        },
        { session },
      )
      .exec();

    return entry;
  }

  /**
   * Debita consumindo lotes em FIFO por vencimento. Falha fechada: se o saldo
   * não cobrir o valor, nada é gravado (dentro da transação do checkout, isso
   * derruba o pedido inteiro — que é o comportamento correto).
   */
  async debit(
    input: DebitInput,
    session?: ClientSession,
  ): Promise<LoyaltyEntryDocument | null> {
    const amount = Math.floor(input.amount);
    if (amount <= 0) return null;

    const existing = await this.entries
      .findOne({ dedupeKey: input.dedupeKey })
      .session(session ?? null)
      .exec();
    if (existing) return null;

    const lots = await this.openLots(input.accountId, input.kind, session);
    const available = lots.reduce((sum, lot) => sum + lot.remaining, 0);
    if (available < amount) {
      throw new ConflictException(
        'Saldo de fidelidade insuficiente para esta operação.',
      );
    }

    let left = amount;
    for (const lot of lots) {
      if (left === 0) break;
      const take = Math.min(left, lot.remaining);
      const consumed = await this.entries
        .updateOne(
          { _id: lot._id, remaining: { $gte: take } },
          { $inc: { remaining: -take } },
          { session },
        )
        .exec();
      // Sem transação (mongo standalone de dev), outra requisição pode ter
      // consumido o lote no meio — pula e tenta o próximo.
      if (consumed.modifiedCount === 1) left -= take;
    }
    if (left > 0) {
      throw new ConflictException(
        'Saldo de fidelidade insuficiente para esta operação.',
      );
    }

    const balanceField = BALANCE_FIELD[input.kind];
    const debited = await this.accounts
      .updateOne(
        { _id: input.accountId, [balanceField]: { $gte: amount } },
        { $inc: { [balanceField]: -amount }, $set: { lastActivityAt: new Date() } },
        { session },
      )
      .exec();
    if (debited.modifiedCount !== 1) {
      throw new ConflictException(
        'Saldo de fidelidade insuficiente para esta operação.',
      );
    }

    const [entry] = await this.entries.create(
      [
        {
          accountId: new Types.ObjectId(String(input.accountId)),
          kind: input.kind,
          amount: -amount,
          reason: input.reason,
          sourceType: input.sourceType,
          sourceId: input.sourceId ?? '',
          dedupeKey: input.dedupeKey,
          remaining: 0,
          expiresAt: null,
          description: input.description ?? '',
        },
      ],
      { session },
    );
    return entry;
  }

  /**
   * Desfaz o que um pedido gerou e devolve o que ele consumiu. Chamado no
   * cancelamento.
   *
   * Assimetria proposital: o crédito só é retirado no que ainda RESTA do lote.
   * Se o cliente já gastou o cashback daquele pedido numa segunda compra,
   * cobrar de volta produziria saldo negativo e uma cobrança surpresa — o
   * prejuízo do estorno fica com a loja, que é quem controla o cancelamento.
   */
  async reverseSource(
    sourceType: LoyaltySourceType,
    sourceId: string,
    options: { restoreExpiresAt?: Date | null; description?: string } = {},
    session?: ClientSession,
  ): Promise<{ revoked: number; restored: number }> {
    const related = await this.entries
      .find({ sourceType, sourceId, reason: { $nin: ['reversed', 'expired'] } })
      .session(session ?? null)
      .limit(MAX_OPEN_LOTS)
      .exec();

    let revoked = 0;
    let restored = 0;

    for (const entry of related) {
      if (entry.amount > 0) {
        // Crédito gerado pelo pedido: retira o que sobrou do lote.
        const clawback = entry.remaining;
        if (clawback <= 0) continue;
        const zeroed = await this.entries
          .updateOne(
            { _id: entry._id, remaining: clawback },
            { $set: { remaining: 0 } },
            { session },
          )
          .exec();
        if (zeroed.modifiedCount !== 1) continue;

        await this.accounts
          .updateOne(
            { _id: entry.accountId },
            { $inc: { [BALANCE_FIELD[entry.kind]]: -clawback } },
            { session },
          )
          .exec();
        await this.entries.create(
          [
            {
              accountId: entry.accountId,
              kind: entry.kind,
              amount: -clawback,
              reason: 'reversed',
              sourceType,
              sourceId,
              dedupeKey: `reverse:revoke:${String(entry._id)}`,
              remaining: 0,
              expiresAt: null,
              description: options.description ?? 'Estorno de pedido cancelado',
            },
          ],
          { session },
        );
        revoked += clawback;
        continue;
      }

      // Débito feito pelo pedido: devolve o saldo como lote novo.
      const refund = Math.abs(entry.amount);
      const credited = await this.credit(
        {
          accountId: entry.accountId,
          kind: entry.kind,
          amount: refund,
          reason: 'reversed',
          sourceType,
          sourceId,
          dedupeKey: `reverse:restore:${String(entry._id)}`,
          expiresAt: options.restoreExpiresAt ?? null,
          description: options.description ?? 'Devolução de pedido cancelado',
        },
        session,
      );
      if (credited) restored += refund;
    }

    if (revoked || restored) {
      this.logger.log(
        `Fidelidade ${sourceType}/${sourceId}: ${revoked} revogado(s), ${restored} devolvido(s).`,
      );
    }
    return { revoked, restored };
  }

  /**
   * Expira os lotes vencidos de UMA loja. Cada lote vira uma entrada negativa
   * própria, para que o extrato do cliente mostre exatamente o que venceu.
   */
  async expireDue(now = new Date(), limit = 200): Promise<number> {
    const due = await this.entries
      .find({ remaining: { $gt: 0 }, expiresAt: { $ne: null, $lte: now } })
      .sort({ expiresAt: 1 })
      .limit(limit)
      .exec();

    let expired = 0;
    for (const lot of due) {
      const amount = lot.remaining;
      const zeroed = await this.entries
        .updateOne(
          { _id: lot._id, remaining: amount },
          { $set: { remaining: 0 } },
        )
        .exec();
      if (zeroed.modifiedCount !== 1) continue;

      await this.accounts
        .updateOne(
          { _id: lot.accountId },
          { $inc: { [BALANCE_FIELD[lot.kind]]: -amount } },
        )
        .exec();
      await this.entries.create({
        accountId: lot.accountId,
        kind: lot.kind,
        amount: -amount,
        reason: 'expired',
        sourceType: 'system',
        sourceId: String(lot._id),
        dedupeKey: `expire:${String(lot._id)}`,
        remaining: 0,
        expiresAt: null,
        description: 'Saldo expirado',
      });
      expired += 1;
    }
    return expired;
  }

  /** Saldo real conforme o razão — a autoridade sobre o cache da conta. */
  async computeBalances(
    accountId: Types.ObjectId | string,
  ): Promise<{ points: number; cashback: number }> {
    const rows = await this.entries.aggregate<{ _id: LoyaltyKind; total: number }>([
      { $match: { accountId: new Types.ObjectId(String(accountId)) } },
      { $group: { _id: '$kind', total: { $sum: '$amount' } } },
    ]);
    const points = rows.find((row) => row._id === 'points')?.total ?? 0;
    const cashback = rows.find((row) => row._id === 'cashback')?.total ?? 0;
    return { points: Math.max(0, points), cashback: Math.max(0, cashback) };
  }

  /**
   * Recalcula o cache de saldo a partir do razão. Só grava se divergir, e
   * loga quando grava: divergência silenciosa é justamente o que não queremos.
   */
  async reconcile(
    accountId: Types.ObjectId | string,
  ): Promise<{ points: number; cashback: number; drifted: boolean }> {
    const balances = await this.computeBalances(accountId);
    const result = await this.accounts
      .updateOne(
        {
          _id: accountId,
          $or: [
            { pointsBalance: { $ne: balances.points } },
            { cashbackBalance: { $ne: balances.cashback } },
          ],
        },
        {
          $set: {
            pointsBalance: balances.points,
            cashbackBalance: balances.cashback,
          },
        },
      )
      .exec();
    const drifted = result.modifiedCount === 1;
    if (drifted) {
      this.logger.warn(
        `Conta ${String(accountId)}: saldo em cache divergia do razão e foi corrigido.`,
      );
    }
    return { ...balances, drifted };
  }

  /** Extrato paginado para a área do cliente. */
  async statement(
    accountId: Types.ObjectId | string,
    page = 1,
    limit = 20,
  ): Promise<{ items: ApiEntity<LoyaltyEntry>[]; total: number }> {
    const filter = { accountId: new Types.ObjectId(String(accountId)) };
    const [documents, total] = await Promise.all([
      this.entries
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      this.entries.countDocuments(filter),
    ]);
    return { items: documents.map(toApiEntity), total };
  }

  /** Lote mais próximo de vencer — alimenta o aviso "seu saldo expira em…". */
  async nextExpiringLot(
    accountId: Types.ObjectId | string,
    kind: LoyaltyKind,
  ): Promise<{ amount: number; expiresAt: Date } | null> {
    const lot = await this.entries
      .findOne({
        accountId: new Types.ObjectId(String(accountId)),
        kind,
        remaining: { $gt: 0 },
        expiresAt: { $ne: null },
      })
      .sort({ expiresAt: 1 })
      .lean()
      .exec();
    if (!lot?.expiresAt) return null;
    return { amount: lot.remaining, expiresAt: lot.expiresAt };
  }

  /**
   * Lotes com saldo, ordenados por vencimento — os que expiram primeiro na
   * frente, os perpétuos no fim. A ordenação final é em memória porque o Mongo
   * coloca `null` ANTES de qualquer data em ordem crescente, o que gastaria os
   * lotes eternos primeiro e deixaria o cliente perder o saldo com prazo.
   */
  private async openLots(
    accountId: Types.ObjectId | string,
    kind: LoyaltyKind,
    session?: ClientSession,
  ): Promise<LoyaltyEntryDocument[]> {
    const lots = await this.entries
      .find({
        accountId: new Types.ObjectId(String(accountId)),
        kind,
        remaining: { $gt: 0 },
      })
      .sort({ createdAt: 1 })
      .limit(MAX_OPEN_LOTS)
      .session(session ?? null)
      .exec();

    return lots.sort((a, b) => {
      if (a.expiresAt && b.expiresAt) {
        return a.expiresAt.getTime() - b.expiresAt.getTime();
      }
      if (a.expiresAt) return -1;
      if (b.expiresAt) return 1;
      return a.createdAt.getTime() - b.createdAt.getTime();
    });
  }
}
