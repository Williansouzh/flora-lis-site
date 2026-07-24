import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Types } from 'mongoose';
import {
  currentTenant,
  TenantContextMissingError,
} from 'src/common/tenant-context';
import { TransactionRunner } from 'src/common/transaction.runner';
import type { AuthenticatedUser } from 'src/common/roles';
import type { ApiEntity } from 'src/common/schema.helpers';
import { AuditService } from '../audit/audit.service';
import { ProductsRepository } from '../products/products.repository';
import { StockService, type SaleEntry } from '../stock/stock.service';
import { PixService } from '../payments/pix.service';
import { MercadoPagoService } from '../payments/mercadopago.service';
import { CouponsService } from '../coupons/coupons.service';
import { PickupPointsService } from '../pickup-points/pickup-points.service';
import { SettingsService } from '../settings/settings.service';
import { DeliveryZonesService } from '../delivery-zones/delivery-zones.service';
import { OutboxRepository } from '../outbox/outbox.repository';
import { OperationalMetricsService } from '../observability/operational-metrics.service';
import { CreateOrderDto } from './dto/create-order.dto';
import {
  GiftCard,
  Order,
  OrderDocument,
  OrderItem,
  OrderStatus,
  PaymentStatus,
  PickupSnapshot,
} from './schemas/order.schema';
import { OrdersRepository } from './orders.repository';

const STATUS_LABELS: Record<string, string> = {
  pendente: 'Pendente',
  confirmado: 'Confirmado',
  em_preparo: 'Em preparo',
  em_entrega: 'Em entrega',
  entregue: 'Entregue',
  cancelado: 'Cancelado',
};

const ORDER_STATUS_RANK: Partial<Record<OrderStatus, number>> = {
  pendente: 0,
  confirmado: 1,
  em_preparo: 2,
  em_entrega: 3,
  entregue: 4,
};
const REFUND_LEASE_MS = 60_000;
const MAX_REFUND_BACKOFF_MS = 60 * 60_000;
const PAYMENT_INITIALIZATION_LEASE_MS = 60_000;
const MAX_PAYMENT_INITIALIZATION_BACKOFF_MS = 60 * 60_000;

interface CheckoutPaymentConfig {
  settings: {
    paymentGateway?: string;
    mercadoPagoOfflineFallbackEnabled?: boolean;
    pixKey?: string;
    pixReceiverName?: string;
    pixCity?: string;
  };
  mercadoPagoAccessToken: string;
}

interface PixChargeResult {
  pixCode: string;
  gatewayPaymentId: string | null;
  paymentRail: 'mercadopago' | 'pix_offline';
  fallbackUsed: boolean;
  fallbackReason?: string;
}

/**
 * Fontes permitidas para uma transição. Avanços podem pular etapas (a operação
 * real nem sempre registra cada clique), mas nunca voltam no tempo.
 */
function allowedSourcesFor(target: OrderStatus): OrderStatus[] {
  if (target === 'cancelado') {
    return ['pendente', 'confirmado', 'em_preparo', 'em_entrega'];
  }
  const targetRank = ORDER_STATUS_RANK[target];
  if (targetRank == null) return [];
  return (Object.entries(ORDER_STATUS_RANK) as [OrderStatus, number][])
    .filter(([, rank]) => rank < targetRank)
    .map(([status]) => status);
}

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private readonly repo: OrdersRepository,
    private readonly products: ProductsRepository,
    private readonly stock: StockService,
    private readonly pix: PixService,
    private readonly mp: MercadoPagoService,
    private readonly coupons: CouponsService,
    private readonly pickupPoints: PickupPointsService,
    private readonly settingsService: SettingsService,
    private readonly deliveryZones: DeliveryZonesService,
    private readonly tx: TransactionRunner,
    private readonly audit: AuditService,
    private readonly outbox: OutboxRepository,
    private readonly config: ConfigService,
    private readonly metrics: OperationalMetricsService,
  ) {}

  /**
   * Cria o pedido com segurança:
   *  1. Recalcula TODOS os preços a partir do catálogo (cliente não é confiável).
   *  2. Debita o estoque de forma atômica, item a item.
   *  3. Em qualquer falha de estoque, faz rollback do que já debitou.
   * `customerId` (opcional) vincula o pedido a um cliente logado.
   */
  async create(
    dto: CreateOrderDto,
    customerId?: string,
  ): Promise<OrderDocument> {
    if (dto.items.length === 0) {
      throw new BadRequestException('O carrinho está vazio.');
    }
    if (dto.idempotencyKey) {
      const existing = await this.repo.findByIdempotencyKey(dto.idempotencyKey);
      if (existing) return this.initializePayment(existing, true);
    }

    // Resolve a forma de entrega ANTES de mexer no estoque (falha barata).
    const deliveryMethod = dto.deliveryMethod ?? 'entrega';
    const { address, pickupPoint } = await this.resolveFulfillment(
      deliveryMethod,
      dto,
    );

    // Configurações da loja lidas UMA vez (antes: 4 leituras separadas por
    // pedido — taxa do cartão, gateway e token). O frete pode fazer 1 leitura
    // extra encapsulada no DeliveryZonesService quando cai no fallback.
    const { settings, mercadoPagoAccessToken } =
      await this.settingsService.getCheckoutSettings();

    // Cartão (opcional) — taxa vem das configurações do BD, nunca do cliente.
    const giftCard: GiftCard | null = dto.giftCard
      ? {
          message: dto.giftCard.message,
          from: dto.giftCard.from ?? '',
          to: dto.giftCard.to ?? '',
        }
      : null;
    // Frete: zona correspondente ao CEP quando cadastrada, senão taxa padrão.
    const [giftCardFee, deliveryFee] = await Promise.all([
      Promise.resolve(giftCard ? settings.giftCardPrice : 0),
      deliveryMethod === 'entrega' && address
        ? this.deliveryZones.quote(address.zipCode).then((q) => q.fee)
        : Promise.resolve(0),
    ]);

    const items: OrderItem[] = [];
    let subtotal = 0;
    let total = 0;

    // Resolve cada item contra o catálogo (preço e disponibilidade reais).
    const resolved = await Promise.all(
      dto.items.map(async (requested) => {
        const product = await this.products.findById(requested.productId);
        return { requested, product };
      }),
    );

    for (const { requested, product } of resolved) {
      if (!product || !product.isActive) {
        throw new ConflictException(
          `Produto indisponível: ${requested.productId}.`,
        );
      }

      // Variações: o preço é o da variação escolhida (sem promoção por
      // variação). Produto com variações exige a escolha de uma.
      let listPrice = product.price;
      let effective = product.discountPrice ?? product.price;
      let variantLabel: string | null = null;
      if (requested.variantLabel) {
        const variant = product.variants?.find(
          (v) => v.label === requested.variantLabel,
        );
        if (!variant) {
          throw new ConflictException(
            `Variação indisponível: ${product.name} (${requested.variantLabel}).`,
          );
        }
        listPrice = variant.price;
        effective = variant.price;
        variantLabel = variant.label;
      } else if (product.variants?.length) {
        throw new BadRequestException(
          `Selecione uma variação para "${product.name}".`,
        );
      }

      subtotal += listPrice * requested.quantity;
      total += effective * requested.quantity;
      items.push({
        productId: product.id,
        name: product.name,
        variantLabel,
        unitPrice: effective,
        unitCost: product.cost ?? 0,
        quantity: requested.quantity,
      });
    }

    /*
     * Pré-checagem de disponibilidade ANTES de falar com o gateway. Não
     * substitui o débito atômico lá embaixo (duas compras simultâneas ainda
     * competem pela última unidade) — serve para não abrir cobrança no Mercado
     * Pago de um pedido que já nasce condenado por falta de estoque.
     */
    for (const { requested, product } of resolved) {
      if ((product?.stock ?? 0) < requested.quantity) {
        throw new ConflictException(
          `Estoque insuficiente para ${product?.name ?? requested.productId}.`,
        );
      }
    }

    // Cupom (leitura) — o desconto incide sobre `total`, já com as promoções.
    let couponDiscount = 0;
    let couponId: string | undefined;
    if (dto.couponCode) {
      const couponResult = await this.coupons.validate(dto.couponCode, total);
      couponDiscount = couponResult.discountAmount;
      couponId = couponResult.coupon.id;
    }

    const grandTotal = Math.max(0, total + giftCardFee + deliveryFee - couponDiscount);
    const accessToken = randomUUID();

    const saleEntries: SaleEntry[] = [];

    /*
     * Núcleo atômico do checkout: débito de estoque, gravação do pedido e
     * consumo do cupom. Com replica set isso é UMA transação — ou tudo é
     * gravado, ou nada. Sem replica set, o TransactionRunner roda o mesmo
     * bloco sem sessão e a compensação manual (`rollbackStock`) assume.
     */
    let order: OrderDocument;
    try {
      order = await this.tx.run(async (session) => {
        const debited: { id: string; quantity: number }[] = [];
        saleEntries.length = 0;

        try {
          for (const { requested, product } of resolved) {
            const updated = await this.products.decrementStock(
              requested.productId,
              requested.quantity,
              session,
            );
            if (!updated) {
              throw new ConflictException(
                `Estoque insuficiente para ${product?.name ?? requested.productId}.`,
              );
            }
            debited.push({ id: requested.productId, quantity: requested.quantity });
            saleEntries.push({
              productId: requested.productId,
              productName: product?.name ?? requested.productId,
              quantity: requested.quantity,
              resultingStock: updated.stock,
            });
          }

          const created = await this.repo.create(
            {
              idempotencyKey: dto.idempotencyKey ?? null,
              items,
              subtotal,
              discount: subtotal - total + couponDiscount,
              giftCardFee,
              deliveryFee,
              total: grandTotal,
              customerName: dto.customerName,
              customerPhone: dto.customerPhone,
              customerEmail: dto.customerEmail ?? null,
              deliveryMethod,
              address,
              pickupPoint,
              giftCard,
              deliveryDate: dto.deliveryDate?.trim() ? dto.deliveryDate : null,
              deliveryTimeWindow: dto.deliveryTimeWindow ?? null,
              paymentMethod: 'pix',
              paymentStatus: 'pending',
              paymentInitializationStatus: 'pending',
              status: 'pendente',
              accessToken,
              // O pedido precisa existir ANTES da chamada externa. Um webhook
              // muito rápido já consegue encontrá-lo por accessToken.
              pixCode: '',
              gatewayPaymentId: null,
              customerId: customerId ? new Types.ObjectId(customerId) : null,
            },
            session,
          );

          // Dentro da transação: o uso do cupom não pode "vazar" se o pedido
          // não for gravado (era `void`, e um erro aqui passava despercebido).
          if (couponId) {
            const claimed = await this.coupons.claimUsage(couponId, session);
            if (!claimed) {
              throw new ConflictException(
                'O cupom se esgotou enquanto o pedido era finalizado.',
              );
            }
          }

          await this.outbox.enqueue(
            {
              type: 'order.created',
              aggregateId: created.id,
              deduplicationKey: `order.created:${created.id}`,
              payload: {
                saleEntries: saleEntries.map((entry) => ({ ...entry })),
              },
            },
            session,
          );

          return created;
        } catch (err) {
          // Com sessão, o abort da transação já desfaz os débitos.
          if (!session) await this.rollbackStock(debited);
          throw err;
        }
      });
    } catch (err) {
      /*
       * Duas instâncias podem não enxergar a chave no primeiro read e disputar
       * o índice único. A perdedora devolve o agregado vencedor, em vez de
       * transformar um retry seguro em erro/segundo pedido.
       */
      const raced = dto.idempotencyKey
        ? await this.repo.findByIdempotencyKey(dto.idempotencyKey)
        : null;
      if (raced) return this.initializePayment(raced, true);
      throw err;
    }

    return this.initializePayment(order, true, {
      settings,
      mercadoPagoAccessToken,
    });
  }

  /**
   * Toma um lease antes da rede e persiste o resultado. O ID idempotente do MP
   * é derivado do accessToken, então browser, cron e outra instância podem
   * retomar a mesma saga sem criar cobranças distintas.
   */
  private async initializePayment(
    order: OrderDocument,
    force: boolean,
    paymentConfig?: CheckoutPaymentConfig,
  ): Promise<OrderDocument> {
    if (
      order.paymentInitializationStatus === 'ready' ||
      Boolean(order.pixCode || order.gatewayPaymentId)
    ) {
      return order;
    }

    const claimed = await this.repo.claimPaymentInitialization(
      order.id,
      new Date(Date.now() + PAYMENT_INITIALIZATION_LEASE_MS),
      force,
    );
    if (!claimed) {
      const current = await this.repo.findById(order.id);
      if (
        current &&
        (current.paymentInitializationStatus === 'ready' ||
          Boolean(current.pixCode || current.gatewayPaymentId))
      ) {
        return current;
      }
      throw new ServiceUnavailableException(
        'O pagamento deste pedido já está sendo preparado. Tente novamente em instantes.',
      );
    }

    try {
      const config =
        paymentConfig ?? (await this.settingsService.getCheckoutSettings());
      const result = await this.resolvePixCharge({
        settings: config.settings,
        mercadoPagoAccessToken: config.mercadoPagoAccessToken,
        amount: claimed.total,
        accessToken: claimed.accessToken,
        customerName: claimed.customerName,
        customerEmail: claimed.customerEmail ?? '',
      });
      const completed = await this.repo.completePaymentInitialization(
        claimed.id,
        result,
      );
      if (!completed) {
        throw new Error(
          'A instrução de pagamento foi criada, mas não pôde ser persistida.',
        );
      }

      if (result.fallbackUsed) {
        this.metrics.paymentFallbackUsed();
        this.logger.error(
          `Pedido ${claimed.id}: contingência Pix offline ativada (${result.fallbackReason ?? 'falha no gateway'}).`,
        );
        await this.audit.record({
          action: 'order.payment_fallback',
          entity: 'order',
          entityId: claimed.id,
          changedFields: ['paymentRail', 'paymentFallbackUsed'],
          summary:
            'Mercado Pago indisponível; política da loja ativou Pix direto com confirmação manual.',
        });
      } else if (claimed.paymentInitializationAttempts > 1) {
        this.metrics.paymentInitializationRecovered();
        await this.audit.record({
          action: 'order.payment_initialization_recovered',
          entity: 'order',
          entityId: claimed.id,
          changedFields: ['paymentInitializationStatus', 'paymentRail'],
          summary: 'Inicialização do pagamento recuperada por retry idempotente.',
        });
      }
      return completed;
    } catch (error) {
      const message = this.safePaymentInitializationError(error);
      const delay = Math.min(
        30_000 *
          2 ** Math.max(0, claimed.paymentInitializationAttempts - 1),
        MAX_PAYMENT_INITIALIZATION_BACKOFF_MS,
      );
      await this.repo.failPaymentInitialization(
        claimed.id,
        message,
        new Date(Date.now() + delay),
      );
      this.metrics.paymentInitializationFailed();
      this.logger.error(
        `Pedido ${claimed.id}: inicialização do pagamento falhou: ${message}`,
      );
      await this.audit.record({
        action: 'order.payment_initialization_failed',
        entity: 'order',
        entityId: claimed.id,
        changedFields: ['paymentInitializationStatus'],
        summary: `Cobrança não criada; retry automático agendado. Motivo: ${message}`,
      });
      throw new BadGatewayException(
        'O pedido foi reservado, mas o pagamento não pôde ser preparado. Tente finalizar novamente; a cobrança não será duplicada.',
      );
    }
  }

  /**
   * Código Pix do pedido: via Mercado Pago quando configurado; caso contrário,
   * BR Code com a chave da loja. A troca MP → Pix direto só ocorre quando a
   * política de contingência foi habilitada explicitamente.
   */
  private async resolvePixCharge(input: {
    settings: CheckoutPaymentConfig['settings'];
    mercadoPagoAccessToken: string;
    amount: number;
    accessToken: string;
    customerName: string;
    customerEmail: string;
  }): Promise<PixChargeResult> {
    const { settings, amount, accessToken } = input;

    const buildOfflinePix = (): string => {
      if (!settings.pixKey) return '';
      const { brcode } = this.pix.buildCharge({
        amount,
        txid: accessToken.replace(/-/g, ''),
        key: settings.pixKey,
        receiverName: settings.pixReceiverName || currentTenant()?.name || 'Loja',
        city: settings.pixCity || 'BRASIL',
      });
      return brcode;
    };

    if (settings.paymentGateway !== 'mercadopago') {
      return {
        pixCode: buildOfflinePix(),
        gatewayPaymentId: null,
        paymentRail: 'pix_offline',
        fallbackUsed: false,
      };
    }

    try {
      const mpToken = input.mercadoPagoAccessToken;
      if (!mpToken) {
        throw new Error('Credencial do Mercado Pago não está configurada.');
      }
      const tenant = currentTenant();
      const apiPublicUrl = this.config.get<string>('apiPublicUrl') ?? '';
      const mpResult = await this.mp.createPixPayment(mpToken, {
        amount,
        orderId: accessToken,
        customerName: input.customerName,
        customerEmail: input.customerEmail,
        storeName: tenant?.name,
        notificationUrl:
          apiPublicUrl && tenant
            ? `${apiPublicUrl}/payments/webhook?tenant=${tenant.slug}`
            : undefined,
      });
      if (!mpResult.pixCode || !mpResult.paymentId) {
        throw new Error('Mercado Pago respondeu sem instrução Pix completa.');
      }
      return {
        pixCode: mpResult.pixCode,
        gatewayPaymentId: mpResult.paymentId,
        paymentRail: 'mercadopago',
        fallbackUsed: false,
      };
    } catch (error) {
      const reason = this.safePaymentInitializationError(error);
      if (settings.mercadoPagoOfflineFallbackEnabled) {
        const pixCode = buildOfflinePix();
        if (pixCode) {
          return {
            pixCode,
            gatewayPaymentId: null,
            paymentRail: 'pix_offline',
            fallbackUsed: true,
            fallbackReason: reason,
          };
        }
      }
      throw error;
    }
  }

  /** Cron/operador retoma inicializações falhas ou leases abandonados. */
  async recoverPaymentInitializations(limit = 25): Promise<void> {
    const due = await this.repo.findPaymentInitializationsDue(limit);
    for (const order of due) {
      try {
        await this.initializePayment(order, false);
      } catch (error) {
        this.logger.warn(
          `Recuperação de pagamento ${order.id}: ${this.safePaymentInitializationError(error)}`,
        );
      }
    }
  }

  private safePaymentInitializationError(error: unknown): string {
    const message =
      error instanceof Error
        ? error.message
        : 'Erro desconhecido ao preparar pagamento.';
    return message.replace(/Bearer\s+\S+/gi, 'Bearer [redacted]').slice(0, 500);
  }

  findAll(): Promise<OrderDocument[]> {
    return this.repo.findAll();
  }

  /** Listagem paginada para o painel admin. */
  async findAllPaginated(filter: {
    page?: number;
    limit?: number;
    status?: OrderStatus;
    search?: string;
    minTotal?: number;
    maxTotal?: number;
  }): Promise<{
    orders: ApiEntity<Order>[];
    total: number;
    page: number;
    limit: number;
    pages: number;
  }> {
    const page = filter.page ?? 1;
    const limit = filter.limit ?? 20;
    const { items, total } = await this.repo.findAllPaginated({ ...filter, page, limit });
    return { orders: items, total, page, limit, pages: Math.ceil(total / limit) };
  }

  findByCustomer(customerId: string): Promise<OrderDocument[]> {
    return this.repo.findByCustomer(customerId);
  }

  async findByCustomerPaginated(
    customerId: string,
    page = 1,
    limit = 20,
  ): Promise<{
    orders: ApiEntity<Order>[];
    total: number;
    page: number;
    limit: number;
    pages: number;
  }> {
    const { items, total } = await this.repo.findByCustomerPaginated(
      customerId,
      page,
      limit,
    );
    return {
      orders: items,
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    };
  }

  /**
   * Leitura pública da página de sucesso: exige o `accessToken` do pedido —
   * o id sozinho não basta, evitando enumeração e vazamento de PII.
   */
  async findPublic(id: string, token: string): Promise<OrderDocument> {
    const order = await this.safeFindById(id);
    if (!order || order.accessToken !== token) {
      throw new NotFoundException('Pedido não encontrado.');
    }
    return order;
  }

  /** Leitura por dono (cliente logado) ou admin. */
  async findOwned(id: string, customerId: string): Promise<OrderDocument> {
    const order = await this.safeFindById(id);
    if (!order) throw new NotFoundException('Pedido não encontrado.');
    if (order.customerId?.toString() !== customerId) {
      throw new ForbiddenException('Este pedido não pertence à sua conta.');
    }
    return order;
  }

  async findByIdForAdmin(id: string): Promise<OrderDocument> {
    const order = await this.safeFindById(id);
    if (!order) throw new NotFoundException('Pedido não encontrado.');
    return order;
  }

  async updateStatus(
    id: string,
    status: OrderStatus,
    actor?: AuthenticatedUser,
    ip?: string,
  ): Promise<OrderDocument> {
    let hasConfirmedRefund = false;
    if (status === 'cancelado') {
      const current = await this.safeFindById(id);
      if (!current) throw new NotFoundException('Pedido não encontrado.');
      if (current.status === 'entregue') {
        throw new ConflictException(
          'Pedido entregue não pode ser cancelado automaticamente.',
        );
      }
      if ((current.paymentStatus ?? 'pending') === 'approved') {
        hasConfirmedRefund = await this.ensureFullRefund(current, actor, ip);
      }
    }

    let transition;
    try {
      transition = await this.transitionOrderStatus(id, status);
    } catch (err) {
      if (status === 'cancelado' && hasConfirmedRefund) {
        await this.repo.markPaymentReconciliationIssue(
          id,
          'refund_completed_order_not_cancelled',
        );
        this.logger.error(
          `Pedido ${id}: reembolso concluído, mas o cancelamento local falhou.`,
        );
      }
      throw err;
    }
    if (!transition.changed) return transition.order;

    await this.audit.record({
      action: 'order.status_changed',
      actor,
      ip,
      entity: 'order',
      entityId: transition.order.id as string,
      changedFields: ['status'],
      summary: `Pedido de ${transition.order.customerName}: ${
        STATUS_LABELS[transition.beforeStatus] ?? transition.beforeStatus
      } → ${STATUS_LABELS[status] ?? status}`,
    });

    return transition.order;
  }

  /**
   * Saga de reembolso: reserva no Mongo, chama o gateway fora de transação e
   * persiste o resultado. O cancelamento/estoque só ocorre depois desta etapa.
   */
  private async ensureFullRefund(
    order: OrderDocument,
    actor?: AuthenticatedUser,
    ip?: string,
  ): Promise<boolean> {
    if (order.refundStatus === 'refunded') return true;

    const unavailableReason = !order.gatewayPaymentId
      ? 'Pagamento aprovado sem identificador do gateway.'
      : null;
    if (unavailableReason) {
      await this.repo.markRefundUnavailable(order.id, unavailableReason);
      await this.recordRefundAudit(
        order,
        'order.refund_failed',
        unavailableReason,
        actor,
        ip,
      );
      throw new ConflictException(
        `${unavailableReason} O pedido não foi cancelado.`,
      );
    }

    const claimed = await this.repo.claimRefund(
      order.id,
      new Date(Date.now() + REFUND_LEASE_MS),
    );
    if (!claimed) {
      const current = await this.repo.findById(order.id);
      if (!current) throw new NotFoundException('Pedido não encontrado.');
      if (current.refundStatus === 'refunded') return true;
      if (current.refundStatus === 'processing') {
        throw new ConflictException(
          'O reembolso deste pedido já está em processamento.',
        );
      }
      throw new ConflictException(
        'Não foi possível reservar o reembolso. Atualize o pedido e tente novamente.',
      );
    }

    try {
      const token = await this.settingsService.getMercadoPagoAccessToken();
      if (!token) {
        throw new Error('Token do Mercado Pago não está configurado.');
      }

      const refund = await this.mp.refundPayment(
        token,
        claimed.gatewayPaymentId!,
        `refund-${claimed.id}`,
        claimed.total,
      );
      const completed = await this.repo.completeRefund(
        claimed.id,
        refund.refundId,
      );
      if (!completed) {
        const current = await this.repo.findById(claimed.id);
        if (current?.refundStatus === 'refunded') return true;
        throw new Error(
          'Reembolso confirmado no gateway, mas não persistido localmente.',
        );
      }

      await this.recordRefundAudit(
        completed,
        'order.refund_succeeded',
        `Reembolso integral confirmado no Mercado Pago (${refund.refundId}).`,
        actor,
        ip,
      );
      return true;
    } catch (err) {
      const message = this.safeRefundError(err);
      const delay = Math.min(
        30_000 * 2 ** Math.max(0, claimed.refundAttempts - 1),
        MAX_REFUND_BACKOFF_MS,
      );
      await this.repo.failRefund(
        claimed.id,
        message,
        new Date(Date.now() + delay),
      );
      await this.recordRefundAudit(
        claimed,
        'order.refund_failed',
        message,
        actor,
        ip,
      );
      throw new BadGatewayException(
        `Reembolso não confirmado. O pedido não foi cancelado: ${message}`,
      );
    }
  }

  private recordRefundAudit(
    order: OrderDocument,
    action: 'order.refund_succeeded' | 'order.refund_failed',
    summary: string,
    actor?: AuthenticatedUser,
    ip?: string,
  ): Promise<void> {
    return this.audit.record({
      action,
      actor,
      ip,
      entity: 'order',
      entityId: order.id as string,
      changedFields: ['refundStatus'],
      summary: `Pedido de ${order.customerName}: ${summary}`,
    });
  }

  private safeRefundError(err: unknown): string {
    const message =
      err instanceof Error ? err.message : 'Erro desconhecido no reembolso.';
    return message.replace(/Bearer\s+\S+/gi, 'Bearer [redacted]').slice(0, 500);
  }

  /**
   * Retoma timeouts, leases abandonados e o raro caso em que o gateway
   * confirmou antes de o cancelamento local ser concluído.
   */
  async recoverRefundCancellations(limit = 25): Promise<void> {
    const due = await this.repo.findRefundsDueForRecovery(limit);
    for (const order of due) {
      try {
        await this.updateStatus(order.id, 'cancelado');
      } catch (err) {
        this.logger.warn(
          `Recuperação do reembolso do pedido ${order.id}: ${this.safeRefundError(err)}`,
        );
      }
    }
  }

  /**
   * Atualiza o status a partir do webhook do gateway. O `external_reference`
   * enviado ao MP é o `accessToken` do pedido (o pedido ainda não tem id no
   * momento da criação do pagamento) — a busca é por ele.
   */
  async updateStatusByGatewayReference(
    externalReference: string,
    paymentStatus: Exclude<PaymentStatus, 'pending'>,
    gatewayPaymentId: string,
    transactionAmount: number,
  ): Promise<void> {
    let changedOrder: OrderDocument | null = null;

    await this.tx.run(async (session) => {
      const order = await this.repo.findByAccessToken(externalReference, session);
      if (!order) return;

      if (Math.round(transactionAmount) !== order.total) {
        throw new ConflictException(
          `Pagamento ${gatewayPaymentId} tem valor divergente do pedido.`,
        );
      }

      const currentPaymentStatus = order.paymentStatus ?? 'pending';
      if (currentPaymentStatus === paymentStatus) return;
      if (currentPaymentStatus !== 'pending') {
        throw new ConflictException(
          `Pagamento já está em estado terminal: ${currentPaymentStatus}.`,
        );
      }

      const paymentChanged = await this.repo.transitionPaymentStatus(
        order.id,
        ['pending'],
        paymentStatus,
        gatewayPaymentId,
        session,
      );
      if (!paymentChanged) return;

      const targetStatus: OrderStatus =
        paymentStatus === 'approved' ? 'confirmado' : 'cancelado';
      const before = await this.repo.transitionStatus(
        order.id,
        ['pendente'],
        targetStatus,
        session,
      );

      // O pagamento pode chegar quando um operador já avançou/cancelou o
      // pedido. O estado financeiro é preservado para reconciliação, mas o
      // webhook não sobrescreve a operação humana.
      if (!before) {
        const current = await this.repo.findById(order.id, session);
        if (
          current?.status === 'cancelado' &&
          paymentStatus === 'approved'
        ) {
          await this.repo.markPaymentReconciliationIssue(
            order.id,
            'approved_after_order_cancelled',
            session,
          );
          this.logger.error(
            `Pedido ${order.id}: pagamento aprovado depois do cancelamento; reembolso/reconciliação obrigatória.`,
          );
        } else if (
          current &&
          current.status !== 'cancelado' &&
          paymentStatus !== 'approved'
        ) {
          await this.repo.markPaymentReconciliationIssue(
            order.id,
            'payment_failed_after_fulfillment_started',
            session,
          );
          this.logger.error(
            `Pedido ${order.id}: pagamento falhou após o fulfillment avançar; reconciliação obrigatória.`,
          );
        }
        return;
      }

      if (targetStatus === 'cancelado') {
        await this.stock.reverseSale(
          before.id,
          before.items.map((item) => ({
            productId: item.productId,
            productName: item.name,
            quantity: item.quantity,
          })),
          session,
        );
      }
      changedOrder = await this.repo.findById(order.id, session);
      if (changedOrder) {
        await this.outbox.enqueue(
          {
            type: 'order.status_changed',
            aggregateId: changedOrder.id,
            deduplicationKey: `order.status:${changedOrder.id}:${targetStatus}`,
            payload: { status: targetStatus },
          },
          session,
        );
      }
    });
  }

  /**
   * CSV incremental: o cursor do Mongo e o Readable respeitam backpressure,
   * então o heap não cresce proporcionalmente ao histórico da loja.
   */
  exportCsvStream(): Readable {
    const tenant = currentTenant();
    if (!tenant) throw new TenantContextMissingError('orders CSV export');
    return Readable.from(this.csvChunks(tenant.tenantId));
  }

  private async *csvChunks(tenantId: string): AsyncGenerator<string> {
    const header = [
      'ID', 'Data', 'Cliente', 'Email', 'Telefone',
      'Método', 'Status', 'Subtotal (R$)', 'Desconto (R$)',
      'Frete (R$)', 'Cartão (R$)', 'Total (R$)', 'Produtos',
    ].join(';');
    yield `\uFEFF${header}\n`;

    for await (const o of this.repo.streamForExport(tenantId)) {
      const fmt = (v: number) => (v / 100).toFixed(2).replace('.', ',');
      const products = o.items.map(i => `${i.name} x${i.quantity}`).join(' | ');
      const row = [
        o.id,
        new Date(o.createdAt).toLocaleString('pt-BR'),
        o.customerName,
        o.customerEmail ?? '',
        o.customerPhone,
        o.deliveryMethod,
        STATUS_LABELS[o.status] ?? o.status,
        fmt(o.subtotal),
        fmt(o.discount),
        fmt(o.deliveryFee ?? 0),
        fmt(o.giftCardFee),
        fmt(o.total),
        products,
      ]
        .map((value) => this.csvCell(value))
        .join(';');
      yield `${row}\n`;
    }
  }

  /** Também neutraliza fórmulas ao abrir o arquivo em Excel/LibreOffice. */
  private csvCell(value: unknown): string {
    let text = String(value ?? '');
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
  }

  /**
   * Resolve entrega vs. retirada. Na retirada, busca o ponto, garante que está
   * ativo e congela um snapshot do endereço no pedido.
   */
  private async resolveFulfillment(
    method: 'entrega' | 'retirada',
    dto: CreateOrderDto,
  ): Promise<{
    address: OrderDocument['address'];
    pickupPoint: PickupSnapshot | null;
  }> {
    if (method === 'retirada') {
      if (!dto.pickupPointId) {
        throw new BadRequestException('Selecione o ponto de retirada.');
      }
      const point = await this.pickupPoints.findById(dto.pickupPointId);
      if (!point.isActive) {
        throw new ConflictException('Ponto de retirada indisponível.');
      }
      const address = `${point.street}, ${point.number}${
        point.complement ? ` - ${point.complement}` : ''
      } — ${point.neighborhood}, ${point.city}/${point.state}`;
      return {
        address: null,
        pickupPoint: { pointId: point.id, name: point.name, address },
      };
    }

    if (!dto.address) {
      throw new BadRequestException('Informe o endereço de entrega.');
    }
    return {
      address: {
        ...dto.address,
        complement: dto.address.complement ?? '',
        deliveryNotes: dto.address.deliveryNotes ?? '',
      },
      pickupPoint: null,
    };
  }

  private async rollbackStock(
    debited: { id: string; quantity: number }[],
  ): Promise<void> {
    await Promise.all(
      debited.map((d) => this.products.decrementStock(d.id, -d.quantity)),
    );
  }

  private async safeFindById(id: string): Promise<OrderDocument | null> {
    if (!Types.ObjectId.isValid(id)) return null;
    return this.repo.findById(id);
  }

  /**
   * Compara-e-troca status e estorna estoque dentro da mesma transação.
   * Repetir exatamente a mesma operação é idempotente; tentar voltar o fluxo
   * ou cancelar um pedido entregue devolve 409.
   */
  private async transitionOrderStatus(
    id: string,
    status: OrderStatus,
  ): Promise<{
    order: OrderDocument;
    beforeStatus: OrderStatus;
    changed: boolean;
  }> {
    if (!Types.ObjectId.isValid(id)) {
      throw new NotFoundException('Pedido não encontrado.');
    }

    return this.tx.run(async (session) => {
      const before = await this.repo.transitionStatus(
        id,
        allowedSourcesFor(status),
        status,
        session,
      );

      if (!before) {
        const current = await this.repo.findById(id, session);
        if (!current) throw new NotFoundException('Pedido não encontrado.');
        if (current.status === status) {
          return {
            order: current,
            beforeStatus: current.status,
            changed: false,
          };
        }
        throw new ConflictException(
          `Transição de ${STATUS_LABELS[current.status] ?? current.status} para ${
            STATUS_LABELS[status] ?? status
          } não é permitida.`,
        );
      }

      if (status === 'cancelado') {
        await this.stock.reverseSale(
          before.id,
          before.items.map((item) => ({
            productId: item.productId,
            productName: item.name,
            quantity: item.quantity,
          })),
          session,
        );
      }

      const updated = await this.repo.findById(id, session);
      if (!updated) throw new NotFoundException('Pedido não encontrado.');
      await this.outbox.enqueue(
        {
          type: 'order.status_changed',
          aggregateId: updated.id,
          deduplicationKey: `order.status:${updated.id}:${status}`,
          payload: { status },
        },
        session,
      );
      return {
        order: updated,
        beforeStatus: before.status,
        changed: true,
      };
    });
  }

}
