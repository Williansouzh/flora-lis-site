import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ClientSession } from 'mongoose';
import { currentTenant } from 'src/common/tenant-context';
import {
  resolveDiscounts,
  type DiscountBreakdown,
  type EarnItem,
} from '../loyalty/loyalty-policy';
import { LoyaltyProgramService } from '../loyalty/loyalty-program.service';
import { LoyaltyService, type LoyaltyContext } from '../loyalty/loyalty.service';
import { MailService } from '../mail/mail.service';
import type { MailTone } from '../mail/mail-loyalty.templates';
import { ProductsRepository } from '../products/products.repository';
import { SettingsService } from '../settings/settings.service';
import { OrdersRepository } from './orders.repository';
import type { OrderDocument } from './schemas/order.schema';

export interface CheckoutLoyaltyInput {
  email?: string | null;
  customerId?: string | null;
  name?: string;
  phone?: string;
  /** Cashback que o cliente pediu para usar, em centavos. */
  requestedCashback?: number;
  merchandiseTotal: number;
  deliveryFee: number;
  giftCardFee: number;
  couponDiscount: number;
  couponFreeShipping?: boolean;
}

export interface CheckoutLoyaltyResult {
  context: LoyaltyContext;
  breakdown: DiscountBreakdown;
}

/**
 * Ponte entre o agregado PEDIDO e o programa de fidelidade.
 *
 * Existe para que o módulo de fidelidade não precise conhecer o schema de
 * pedido: a dependência aponta só numa direção (pedidos → fidelidade), sem
 * `forwardRef`. Tudo que envolve "este pedido específico" — reivindicar o
 * acúmulo, ler categorias dos produtos, avisar sobre a subida de nível — mora
 * aqui.
 */
@Injectable()
export class OrderLoyaltyService {
  private readonly logger = new Logger(OrderLoyaltyService.name);

  constructor(
    private readonly loyalty: LoyaltyService,
    private readonly programs: LoyaltyProgramService,
    private readonly orders: OrdersRepository,
    private readonly products: ProductsRepository,
    private readonly settings: SettingsService,
    private readonly mail: MailService,
    private readonly config: ConfigService,
  ) {}

  /**
   * Resolve benefícios para um checkout. `null` quando o programa está
   * desligado ou o comprador não participa — e nesse caso o checkout mantém
   * exatamente o cálculo que sempre teve.
   *
   * Resgate de cashback exige `customerId`: o saldo é dinheiro, e uma loja em
   * que basta digitar o e-mail de outra pessoa para gastar o saldo dela não
   * tem programa de fidelidade, tem um problema de segurança.
   */
  async forCheckout(
    input: CheckoutLoyaltyInput,
  ): Promise<CheckoutLoyaltyResult | null> {
    const context = await this.loyalty.contextFor({
      email: input.email,
      customerId: input.customerId,
      name: input.name,
      phone: input.phone,
    });
    if (!context) return null;

    const canRedeem = Boolean(input.customerId);
    const breakdown = resolveDiscounts(
      {
        merchandiseTotal: input.merchandiseTotal,
        deliveryFee: input.deliveryFee,
        giftCardFee: input.giftCardFee,
        couponDiscount: input.couponDiscount,
        couponFreeShipping: input.couponFreeShipping ?? false,
        tierDiscountPercent: context.tierDiscountPercent,
        tierFreeShipping: context.tierFreeShipping,
        requestedCashback: canRedeem ? (input.requestedCashback ?? 0) : 0,
        availableCashback: canRedeem ? context.availableCashback : 0,
      },
      LoyaltyProgramService.policyOf(context.program),
    );
    return { context, breakdown };
  }

  /**
   * Reage a uma mudança de status. É o único ponto que a outbox precisa
   * chamar: acumular na entrega e estornar no cancelamento são dois lados do
   * mesmo fato, e mantê-los juntos evita que um seja ligado sem o outro.
   */
  async applyStatusChange(order: OrderDocument): Promise<void> {
    if (order.status === 'entregue') return this.accrue(order);
    if (order.status === 'cancelado') return this.reverse(order);
  }

  /** Consome o saldo dentro da transação do checkout. */
  redeem(
    input: { accountId: string; orderId: string; amount: number },
    session?: ClientSession,
  ) {
    return this.loyalty.redeemCashback(input, session);
  }

  /**
   * Acumula o que o pedido gerou. Chamado quando o pedido chega a `entregue`.
   *
   * A escrita condicional em `loyaltyAccruedAt` é o guardião: se duas réplicas
   * drenarem o mesmo evento da outbox, só uma credita.
   */
  async accrue(order: OrderDocument): Promise<void> {
    if (!order.customerEmail || order.status !== 'entregue') return;
    const program = await this.programs.getActive();
    if (!program) return;

    const context = await this.loyalty.contextFor({
      email: order.customerEmail,
      customerId: order.customerId ? String(order.customerId) : null,
      name: order.customerName,
      phone: order.customerPhone,
    });
    if (!context) return;

    const claimed = await this.orders.claimLoyaltyAccrual(order.id as string);
    if (!claimed) return;

    try {
      const result = await this.loyalty.accrueOrder({
        accountId: context.account.id as string,
        orderId: order.id as string,
        items: await this.earnItemsOf(order),
        discount: order.discount,
        cashbackUsed: order.cashbackUsed,
      });
      if (!result) return;

      this.logger.log(
        `Pedido ${order.id as string}: +${result.points} ponto(s), ` +
          `+${result.cashback} centavo(s) de cashback.`,
      );
      if (result.promoted && result.tier.current) {
        await this.notifyTierReached(order, result.tier.current);
      }
    } catch (err) {
      /*
       * Devolve o direito de acumular: sem isto, uma falha transitória (Mongo
       * indisponível no meio do crédito) queimaria o pedido para sempre, e o
       * cliente nunca receberia o cashback daquela compra.
       */
      await this.orders.releaseLoyaltyAccrual(order.id as string);
      throw err;
    }
  }

  /**
   * Estorna o acúmulo e devolve o saldo consumido, no cancelamento. Também
   * roda no reembolso integral — o efeito prático é o mesmo: a venda deixou de
   * existir, e o passivo emitido por ela também.
   */
  async reverse(order: OrderDocument): Promise<void> {
    if (!order.loyaltyAccountId && !order.loyaltyAccruedAt && !order.cashbackUsed) {
      return;
    }
    const accountId = order.loyaltyAccountId
      ? String(order.loyaltyAccountId)
      : null;
    if (!accountId) return;

    const claimed = await this.orders.claimLoyaltyReversal(order.id as string);
    if (!claimed) return;

    const merchandiseNet = Math.max(
      0,
      order.subtotal - order.discount - order.cashbackUsed,
    );
    const result = await this.loyalty.reverseOrder({
      accountId,
      orderId: order.id as string,
      merchandiseNet,
    });
    if (result) {
      this.logger.log(
        `Pedido ${order.id as string} cancelado: ${result.revoked} revogado(s), ` +
          `${result.restored} devolvido(s) à carteira.`,
      );
    }
  }

  /**
   * Itens do pedido com a categoria do produto — o que decide o percentual de
   * cashback de cada linha. Produto excluído do catálogo depois da venda cai
   * em categoria vazia e usa o percentual padrão, em vez de derrubar o
   * acúmulo inteiro.
   */
  private async earnItemsOf(order: OrderDocument): Promise<EarnItem[]> {
    const ids = [...new Set(order.items.map((item) => item.productId))];
    const products = await this.products.findManyByIds(ids);
    const categoryById = new Map(
      products.map((product) => [product.id as string, product.category]),
    );
    return order.items.map((item) => ({
      categoryId: categoryById.get(item.productId) ?? '',
      amount: item.unitPrice * item.quantity,
    }));
  }

  private async notifyTierReached(
    order: OrderDocument,
    tier: { name: string; discountPercent: number; freeShipping: boolean },
  ): Promise<void> {
    if (!order.customerEmail) return;
    const settings = await this.settings.getSettings();
    const benefits = [
      tier.discountPercent > 0 ? `${tier.discountPercent}% de desconto` : '',
      tier.freeShipping ? 'frete grátis' : '',
    ].filter(Boolean);
    if (benefits.length === 0) return;

    try {
      await this.mail.sendTierReached(order.customerEmail, {
        name: order.customerName || 'cliente',
        storeName: currentTenant()?.name ?? 'sua floricultura',
        tierName: tier.name,
        benefits: benefits.join(' e '),
        storeUrl: `${this.config.get<string>('frontendUrl') ?? ''}/conta`,
        tone: (settings.theme?.brandTone || undefined) as MailTone | undefined,
      });
    } catch (err) {
      // O nível já subiu no banco; não avisar é ruim, mas não desfaz o crédito.
      this.logger.warn(
        `Não foi possível avisar sobre o nível ${tier.name}: ${
          err instanceof Error ? err.message : 'erro desconhecido'
        }`,
      );
    }
  }
}
