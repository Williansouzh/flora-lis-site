import { randomBytes } from 'node:crypto';
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model, Types } from 'mongoose';
import { SAFETY_LIST_LIMIT } from 'src/common/collection-limits';
import { ApiEntity, toApiEntity } from 'src/common/schema.helpers';
import { resolveTier, type TierProgress } from './loyalty-tiers';
import type { LoyaltyProgram } from './schemas/loyalty-program.schema';
import {
  LoyaltyAccount,
  LoyaltyAccountDocument,
} from './schemas/loyalty-account.schema';

export interface EnsureAccountInput {
  email: string;
  name?: string;
  phone?: string;
  customerId?: string | null;
}

/**
 * Identidade e totais acumulados do comprador dentro da loja.
 *
 * A chave é o e-mail normalizado (ver o comentário do schema): no Flora & Lis
 * o login do comprador é opcional, então amarrar a carteira à conta faria o
 * cliente perder saldo toda vez que comprasse como convidado.
 */
@Injectable()
export class LoyaltyAccountsService {
  constructor(
    @InjectModel(LoyaltyAccount.name)
    private readonly model: Model<LoyaltyAccountDocument>,
  ) {}

  static normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  /**
   * Encontra ou cria a conta do e-mail. O upsert é atômico: dois pedidos
   * simultâneos do mesmo cliente convergem para uma conta só, em vez de
   * disputarem o índice único.
   */
  async ensure(
    input: EnsureAccountInput,
    session?: ClientSession,
  ): Promise<LoyaltyAccountDocument> {
    const email = LoyaltyAccountsService.normalizeEmail(input.email);
    const setOnInsert: Record<string, unknown> = {
      referralCode: this.newReferralCode(),
    };
    const set: Record<string, unknown> = {};
    // Nome/telefone acompanham o dado mais recente do checkout; nunca apagam o
    // que já existe com um valor vazio.
    if (input.name?.trim()) set.name = input.name.trim();
    if (input.phone?.trim()) set.phone = input.phone.trim();
    if (input.customerId) set.customerId = new Types.ObjectId(input.customerId);

    const account = await this.model
      .findOneAndUpdate(
        { email },
        {
          $setOnInsert: setOnInsert,
          ...(Object.keys(set).length ? { $set: set } : {}),
        },
        { upsert: true, new: true, setDefaultsOnInsert: true, session },
      )
      .exec();
    return account as LoyaltyAccountDocument;
  }

  findByEmail(email: string): Promise<LoyaltyAccountDocument | null> {
    return this.model
      .findOne({ email: LoyaltyAccountsService.normalizeEmail(email) })
      .exec();
  }

  findByReferralCode(code: string): Promise<LoyaltyAccountDocument | null> {
    const normalized = code.trim().toUpperCase();
    if (!normalized) return Promise.resolve(null);
    return this.model.findOne({ referralCode: normalized }).exec();
  }

  async findById(id: string): Promise<LoyaltyAccountDocument> {
    if (!Types.ObjectId.isValid(id)) {
      throw new NotFoundException('Conta de fidelidade não encontrada.');
    }
    const account = await this.model.findById(id).exec();
    if (!account) {
      throw new NotFoundException('Conta de fidelidade não encontrada.');
    }
    return account;
  }

  /**
   * Registra o aceite do titular. Enquanto não houver aceite e o programa
   * exigir opt-in, nada é acumulado — o programa guarda histórico de OCASIÃO
   * (inclusive funeral), e isso é dado sensível sob a LGPD.
   */
  async optIn(accountId: string): Promise<LoyaltyAccountDocument> {
    const account = await this.model
      .findOneAndUpdate(
        { _id: accountId, optInAt: null },
        { $set: { optInAt: new Date() } },
        { new: true },
      )
      .exec();
    return account ?? this.findById(accountId);
  }

  /**
   * Saída do programa: para de acumular e ZERA o saldo. O razão fica — é
   * registro contábil de um passivo que existiu — mas a carteira volta a zero,
   * porque manter saldo de quem pediu para sair é continuar tratando o titular
   * como participante.
   */
  async optOut(accountId: string): Promise<LoyaltyAccountDocument> {
    const account = await this.model
      .findByIdAndUpdate(
        accountId,
        {
          $set: {
            optInAt: null,
            pointsBalance: 0,
            cashbackBalance: 0,
            flowerKinds: [],
          },
        },
        { new: true },
      )
      .exec();
    if (!account) {
      throw new NotFoundException('Conta de fidelidade não encontrada.');
    }
    return account;
  }

  /** A conta pode acumular agora? */
  static canAccrue(
    program: Pick<LoyaltyProgram, 'enabled' | 'requireOptIn'>,
    account: Pick<LoyaltyAccount, 'optInAt'>,
  ): boolean {
    if (!program.enabled) return false;
    if (!program.requireOptIn) return true;
    return account.optInAt !== null;
  }

  /**
   * Soma um pedido aos totais da conta. NÃO é idempotente por si só — quem
   * chama precisa ter ganho a corrida do `claimLoyaltyAccrual` no pedido, que
   * é o guardião de "uma vez por pedido".
   */
  async registerOrder(
    accountId: Types.ObjectId | string,
    input: { merchandiseNet: number; categoryIds: string[] },
    session?: ClientSession,
  ): Promise<LoyaltyAccountDocument | null> {
    const kinds = input.categoryIds.filter(Boolean);
    return this.model
      .findByIdAndUpdate(
        accountId,
        {
          $inc: {
            ordersCount: 1,
            totalSpent: Math.max(0, Math.round(input.merchandiseNet)),
          },
          ...(kinds.length ? { $addToSet: { flowerKinds: { $each: kinds } } } : {}),
          $set: { lastActivityAt: new Date() },
        },
        { new: true, session },
      )
      .exec();
  }

  /** Desfaz a contribuição de um pedido cancelado aos totais. */
  async unregisterOrder(
    accountId: Types.ObjectId | string,
    merchandiseNet: number,
    session?: ClientSession,
  ): Promise<void> {
    await this.model
      .updateOne(
        { _id: accountId },
        {
          $inc: {
            ordersCount: -1,
            totalSpent: -Math.max(0, Math.round(merchandiseNet)),
          },
        },
        { session },
      )
      .exec();
    // `flowerKinds` não é revertido de propósito: o cliente pode ter comprado
    // a mesma categoria em outro pedido, e o conjunto não sabe contar.
    // `refreshTier` reavalia o nível com os totais já corrigidos.
    await this.model
      .updateOne(
        { _id: accountId, ordersCount: { $lt: 0 } },
        { $set: { ordersCount: 0 } },
        { session },
      )
      .exec();
    await this.model
      .updateOne(
        { _id: accountId, totalSpent: { $lt: 0 } },
        { $set: { totalSpent: 0 } },
        { session },
      )
      .exec();
  }

  /**
   * Reavalia o nível. Devolve o progresso e se houve PROMOÇÃO — é o gatilho do
   * e-mail "você chegou a Florista VIP", que só pode sair uma vez por subida.
   */
  async refreshTier(
    accountId: Types.ObjectId | string,
    program: Pick<LoyaltyProgram, 'tiers'>,
    session?: ClientSession,
  ): Promise<{ progress: TierProgress; promoted: boolean }> {
    const account = await this.model
      .findById(accountId)
      .session(session ?? null)
      .exec();
    if (!account) {
      throw new NotFoundException('Conta de fidelidade não encontrada.');
    }

    const progress = resolveTier(program.tiers, {
      ordersCount: account.ordersCount,
      flowerKinds: account.flowerKinds.length,
      totalSpent: account.totalSpent,
    });
    const nextKey = progress.current?.key ?? '';
    if (nextKey === account.tierKey) return { progress, promoted: false };

    const previousIndex = program.tiers.findIndex((t) => t.key === account.tierKey);
    const nextIndex = program.tiers.findIndex((t) => t.key === nextKey);
    await this.model
      .updateOne(
        { _id: accountId },
        { $set: { tierKey: nextKey, tierReachedAt: new Date() } },
        { session },
      )
      .exec();

    return { progress, promoted: nextIndex > previousIndex };
  }

  /** Desconto automático e frete grátis do nível vigente da conta. */
  static tierBenefits(
    program: Pick<LoyaltyProgram, 'tiers'>,
    account: Pick<LoyaltyAccount, 'tierKey'>,
  ): { discountPercent: number; freeShipping: boolean } {
    const tier = program.tiers.find((t) => t.key === account.tierKey);
    return {
      discountPercent: tier?.discountPercent ?? 0,
      freeShipping: tier?.freeShipping ?? false,
    };
  }

  /** Listagem para o painel: quem são os clientes mais fiéis. */
  async findAllPaginated(
    page = 1,
    limit = 20,
  ): Promise<{ items: ApiEntity<LoyaltyAccount>[]; total: number }> {
    const [documents, total] = await Promise.all([
      this.model
        .find()
        .sort({ totalSpent: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(Math.min(limit, SAFETY_LIST_LIMIT))
        .lean()
        .exec(),
      this.model.countDocuments(),
    ]);
    return { items: documents.map(toApiEntity), total };
  }

  /** Passivo total da loja: quanto de cashback ela ainda deve em mercadoria. */
  async outstandingLiability(): Promise<{ cashback: number; points: number }> {
    const [row] = await this.model.aggregate<{
      cashback: number;
      points: number;
    }>([
      {
        $group: {
          _id: null,
          cashback: { $sum: '$cashbackBalance' },
          points: { $sum: '$pointsBalance' },
        },
      },
    ]);
    return { cashback: row?.cashback ?? 0, points: row?.points ?? 0 };
  }

  private newReferralCode(): string {
    return `FL-${randomBytes(4).toString('hex').toUpperCase()}`;
  }
}
