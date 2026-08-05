import { Injectable, Logger } from '@nestjs/common';
import { ClientSession } from 'mongoose';
import {
  pointsEarnedFor,
  prorateDeduction,
  type EarnItem,
} from './loyalty-policy';
import { LoyaltyAccountsService } from './loyalty-accounts.service';
import { LoyaltyLedgerService } from './loyalty-ledger.service';
import { LoyaltyProgramService } from './loyalty-program.service';
import type { LoyaltyAccountDocument } from './schemas/loyalty-account.schema';
import type { LoyaltyProgramDocument } from './schemas/loyalty-program.schema';
import type { TierProgress } from './loyalty-tiers';

/** Tudo que o checkout precisa saber sobre a fidelidade de um comprador. */
export interface LoyaltyContext {
  program: LoyaltyProgramDocument;
  account: LoyaltyAccountDocument;
  tierDiscountPercent: number;
  tierFreeShipping: boolean;
  /** Saldo utilizável AGORA (0 quando não pode acumular/resgatar). */
  availableCashback: number;
}

export interface AccrualInput {
  accountId: string;
  orderId: string;
  /** Itens do pedido com categoria e valor bruto em centavos. */
  items: EarnItem[];
  /** Descontos aplicados ao pedido (nível + cupom), em centavos. */
  discount: number;
  /** Cashback consumido no pedido, em centavos. */
  cashbackUsed: number;
  /** 2 na compra em ocasião cadastrada; 1 no resto. */
  pointsMultiplier?: number;
}

export interface AccrualResult {
  points: number;
  cashback: number;
  merchandiseNet: number;
  promoted: boolean;
  tier: TierProgress;
}

/**
 * Fachada do programa de fidelidade. Concentra as decisões que dependem de
 * MAIS de um dos três serviços de base (programa, contas, razão) — ninguém
 * fora daqui precisa lembrar a ordem "credita, soma totais, reavalia nível".
 *
 * Não conhece o schema de pedido de propósito: a ponte com o agregado pedido
 * vive em `OrderLoyaltyService`, no módulo de pedidos. A dependência aponta
 * numa direção só (pedidos → fidelidade), o que evita `forwardRef` e mantém
 * este módulo testável sem levantar meia aplicação.
 */
@Injectable()
export class LoyaltyService {
  private readonly logger = new Logger(LoyaltyService.name);

  constructor(
    private readonly programs: LoyaltyProgramService,
    private readonly accounts: LoyaltyAccountsService,
    private readonly ledger: LoyaltyLedgerService,
  ) {}

  /**
   * Contexto de fidelidade de um comprador, ou `null` quando o programa está
   * desligado. `email` é a chave; `customerId` só enriquece a conta.
   */
  async contextFor(
    input: { email?: string | null; customerId?: string | null; name?: string; phone?: string },
    session?: ClientSession,
  ): Promise<LoyaltyContext | null> {
    if (!input.email?.trim()) return null;
    const program = await this.programs.getActive();
    if (!program) return null;

    const account = await this.accounts.ensure(
      {
        email: input.email,
        name: input.name,
        phone: input.phone,
        customerId: input.customerId ?? null,
      },
      session,
    );

    const canAccrue = LoyaltyAccountsService.canAccrue(program, account);
    const benefits = LoyaltyAccountsService.tierBenefits(program, account);
    return {
      program,
      account,
      tierDiscountPercent: canAccrue ? benefits.discountPercent : 0,
      tierFreeShipping: canAccrue ? benefits.freeShipping : false,
      availableCashback: canAccrue ? account.cashbackBalance : 0,
    };
  }

  /** Carteira completa para a área do cliente. */
  async walletFor(customerId: string, email: string) {
    const program = await this.programs.get();
    const account = await this.accounts.ensure({ email, customerId });
    const progress = await this.accounts
      .refreshTier(account.id as string, program)
      .then((result) => result.progress);
    const [nextCashbackExpiry, nextPointsExpiry] = await Promise.all([
      this.ledger.nextExpiringLot(account.id as string, 'cashback'),
      this.ledger.nextExpiringLot(account.id as string, 'points'),
    ]);

    return {
      enabled: program.enabled,
      participating: LoyaltyAccountsService.canAccrue(program, account),
      account: {
        id: account.id as string,
        email: account.email,
        name: account.name,
        optInAt: account.optInAt,
        pointsBalance: account.pointsBalance,
        cashbackBalance: account.cashbackBalance,
        totalSpent: account.totalSpent,
        ordersCount: account.ordersCount,
        flowerKinds: account.flowerKinds,
        referralCode: account.referralCode,
      },
      tier: {
        current: progress.current,
        next: progress.next,
        progress: progress.progress,
        missing: progress.missing,
      },
      redeemable: {
        cashbackCents: account.cashbackBalance,
        cashbackMinRedemption: program.cashbackMinRedemption,
        maxCashbackPercentOfOrder: program.maxCashbackPercentOfOrder,
        pointsMinRedemption: program.pointsMinRedemption,
        pointCentsValue: program.pointCentsValue,
      },
      expiring: { cashback: nextCashbackExpiry, points: nextPointsExpiry },
    };
  }

  /**
   * Consome saldo de cashback para um pedido. Deve rodar DENTRO da transação
   * do checkout: se o pedido não for gravado, o saldo não pode sair.
   */
  redeemCashback(
    input: { accountId: string; orderId: string; amount: number },
    session?: ClientSession,
  ) {
    return this.ledger.debit(
      {
        accountId: input.accountId,
        kind: 'cashback',
        amount: input.amount,
        reason: 'redeemed',
        sourceType: 'order',
        sourceId: input.orderId,
        dedupeKey: `cashback:redeem:${input.orderId}`,
        description: 'Usado no pedido',
      },
      session,
    );
  }

  /**
   * Credita o que o pedido gerou e atualiza totais e nível.
   *
   * O acúmulo acontece na ENTREGA, não no pagamento. É o ponto em que a venda
   * está de fato concluída: creditar antes significaria emitir passivo por
   * pedido que ainda pode ser cancelado, estornado ou nem sair para entrega —
   * e cada estorno desses vira saldo já gasto que a loja não recupera.
   *
   * Idempotência: o chamador precisa ter vencido `claimLoyaltyAccrual`; as
   * `dedupeKey` derivadas do `orderId` são a segunda barreira.
   */
  async accrueOrder(
    input: AccrualInput,
    session?: ClientSession,
  ): Promise<AccrualResult | null> {
    const program = await this.programs.getActive();
    if (!program) return null;

    const account = await this.accounts.findById(input.accountId);
    if (!LoyaltyAccountsService.canAccrue(program, account)) {
      this.logger.debug(
        `Pedido ${input.orderId}: conta ${account.email} não participa; nada acumulado.`,
      );
      return null;
    }

    // O que foi pago em dinheiro, rateado por item — a base de tudo.
    const net = prorateDeduction(
      input.items,
      Math.max(0, input.discount) + Math.max(0, input.cashbackUsed),
    );
    const merchandiseNet = net.reduce((sum, item) => sum + item.amount, 0);

    const cashback = net.reduce(
      (sum, item) =>
        sum +
        Math.round(
          (item.amount *
            LoyaltyProgramService.cashbackPercentFor(program, item.categoryId)) /
            100,
        ),
      0,
    );
    const points = pointsEarnedFor(
      merchandiseNet,
      0,
      0,
      program.pointsPerBrl,
      input.pointsMultiplier ?? 1,
    );

    await this.ledger.credit(
      {
        accountId: input.accountId,
        kind: 'cashback',
        amount: cashback,
        reason: 'order_earned',
        sourceType: 'order',
        sourceId: input.orderId,
        dedupeKey: `cashback:earn:${input.orderId}`,
        expiresAt: LoyaltyProgramService.expiryFor(program.cashbackExpiryDays),
        description: 'Cashback da compra',
      },
      session,
    );
    await this.ledger.credit(
      {
        accountId: input.accountId,
        kind: 'points',
        amount: points,
        reason: 'order_earned',
        sourceType: 'order',
        sourceId: input.orderId,
        dedupeKey: `points:earn:${input.orderId}`,
        expiresAt: LoyaltyProgramService.expiryFor(program.pointsExpiryDays),
        description: 'Pontos da compra',
      },
      session,
    );

    await this.accounts.registerOrder(
      input.accountId,
      {
        merchandiseNet,
        categoryIds: net.map((item) => item.categoryId),
      },
      session,
    );
    const { progress, promoted } = await this.accounts.refreshTier(
      input.accountId,
      program,
      session,
    );

    return { points, cashback, merchandiseNet, promoted, tier: progress };
  }

  /**
   * Desfaz o acúmulo de um pedido cancelado e devolve o cashback que ele
   * consumiu. O nível é reavaliado sobre os totais já corrigidos — quem subiu
   * de nível por um pedido cancelado desce de volta.
   */
  async reverseOrder(
    input: { accountId: string; orderId: string; merchandiseNet: number },
    session?: ClientSession,
  ): Promise<{ revoked: number; restored: number } | null> {
    const program = await this.programs.get();
    const result = await this.ledger.reverseSource(
      'order',
      input.orderId,
      {
        restoreExpiresAt: LoyaltyProgramService.expiryFor(
          program.cashbackExpiryDays,
        ),
        description: 'Pedido cancelado',
      },
      session,
    );
    await this.accounts.unregisterOrder(
      input.accountId,
      input.merchandiseNet,
      session,
    );
    await this.accounts.refreshTier(input.accountId, program, session);
    return result;
  }

  /**
   * Pontos por avaliação. Creditados na APROVAÇÃO, não no envio: pagar por
   * conteúdo antes de olhar é abrir uma torneira de avaliação lixo — e o valor
   * da avaliação para a loja está justamente em ser confiável.
   */
  async awardReviewPoints(input: {
    accountId: string;
    reviewId: string;
    textLength: number;
    hasPhoto: boolean;
  }): Promise<number> {
    const program = await this.programs.getActive();
    if (!program) return 0;
    const account = await this.accounts.findById(input.accountId);
    if (!LoyaltyAccountsService.canAccrue(program, account)) return 0;

    const points = LoyaltyService.reviewPointsFor(program, input);
    if (points <= 0) return 0;

    await this.ledger.credit({
      accountId: input.accountId,
      kind: 'points',
      amount: points,
      reason: 'review_approved',
      sourceType: 'review',
      sourceId: input.reviewId,
      dedupeKey: `points:review:${input.reviewId}`,
      expiresAt: LoyaltyProgramService.expiryFor(program.pointsExpiryDays),
      description: 'Avaliação aprovada',
    });
    return points;
  }

  /** Tabela de pontos por esforço da avaliação. Pura, para poder ser testada. */
  static reviewPointsFor(
    program: Pick<LoyaltyProgramDocument, 'reviewPoints'>,
    input: { textLength: number; hasPhoto: boolean },
  ): number {
    const table = program.reviewPoints;
    const isLong = input.textLength >= table.longTextMinLength;
    if (input.hasPhoto && isLong) return table.withPhotoAndLongText;
    if (input.hasPhoto) return table.withPhoto;
    if (isLong) return table.withLongText;
    if (input.textLength > 0) return table.withText;
    return table.ratingOnly;
  }

  /**
   * Credita quem indicou, na primeira compra do indicado. Só uma vez por
   * indicado — a `dedupeKey` é a conta do INDICADO, não o pedido.
   */
  async awardReferral(input: {
    referrerAccountId: string;
    inviteeAccountId: string;
  }): Promise<number> {
    const program = await this.programs.getActive();
    if (!program || program.referralPoints <= 0) return 0;
    const referrer = await this.accounts.findById(input.referrerAccountId);
    if (!LoyaltyAccountsService.canAccrue(program, referrer)) return 0;

    const credited = await this.ledger.credit({
      accountId: input.referrerAccountId,
      kind: 'points',
      amount: program.referralPoints,
      reason: 'referral',
      sourceType: 'referral',
      sourceId: input.inviteeAccountId,
      dedupeKey: `points:referral:${input.inviteeAccountId}`,
      expiresAt: LoyaltyProgramService.expiryFor(program.pointsExpiryDays),
      description: 'Indicação que virou compra',
    });
    return credited ? program.referralPoints : 0;
  }
}
