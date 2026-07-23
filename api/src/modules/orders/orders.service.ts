import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Types } from 'mongoose';
import { currentTenant } from 'src/common/tenant-context';
import { TransactionRunner } from 'src/common/transaction.runner';
import type { AuthenticatedUser } from 'src/common/roles';
import { AuditService } from '../audit/audit.service';
import { ProductsRepository } from '../products/products.repository';
import { StockService, type SaleEntry } from '../stock/stock.service';
import { PixService } from '../payments/pix.service';
import { MercadoPagoService } from '../payments/mercadopago.service';
import { MailService } from '../mail/mail.service';
import { CouponsService } from '../coupons/coupons.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PickupPointsService } from '../pickup-points/pickup-points.service';
import { SettingsService } from '../settings/settings.service';
import { DeliveryZonesService } from '../delivery-zones/delivery-zones.service';
import { CreateOrderDto } from './dto/create-order.dto';
import {
  GiftCard,
  OrderDocument,
  OrderItem,
  OrderStatus,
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

@Injectable()
export class OrdersService {
  constructor(
    private readonly repo: OrdersRepository,
    private readonly products: ProductsRepository,
    private readonly stock: StockService,
    private readonly pix: PixService,
    private readonly mp: MercadoPagoService,
    private readonly mail: MailService,
    private readonly coupons: CouponsService,
    private readonly notifications: NotificationsService,
    private readonly pickupPoints: PickupPointsService,
    private readonly settingsService: SettingsService,
    private readonly deliveryZones: DeliveryZonesService,
    private readonly tx: TransactionRunner,
    private readonly audit: AuditService,
    private readonly config: ConfigService,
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

    // Resolve a forma de entrega ANTES de mexer no estoque (falha barata).
    const deliveryMethod = dto.deliveryMethod ?? 'entrega';
    const { address, pickupPoint } = await this.resolveFulfillment(
      deliveryMethod,
      dto,
    );

    // Configurações da loja lidas UMA vez (antes: 4 leituras separadas por
    // pedido — taxa do cartão, gateway e token). O frete pode fazer 1 leitura
    // extra encapsulada no DeliveryZonesService quando cai no fallback.
    const settings = await this.settingsService.getSettings();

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

    /*
     * Cobrança Pix resolvida FORA da transação: é chamada de rede. Transação
     * do Mongo segura locks e expira em 60s — esperar um gateway lá dentro é
     * receita de abort sob lentidão do MP. Se o pedido falhar depois daqui, a
     * cobrança simplesmente expira sem ser paga.
     */
    const { pixCode, gatewayPaymentId } = await this.resolvePixCharge({
      settings,
      amount: grandTotal,
      accessToken,
      customerName: dto.customerName,
      customerEmail: dto.customerEmail ?? '',
    });

    const saleEntries: SaleEntry[] = [];

    /*
     * Núcleo atômico do checkout: débito de estoque, gravação do pedido e
     * consumo do cupom. Com replica set isso é UMA transação — ou tudo é
     * gravado, ou nada. Sem replica set, o TransactionRunner roda o mesmo
     * bloco sem sessão e a compensação manual (`rollbackStock`) assume.
     */
    const order = await this.tx.run(async (session) => {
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
            status: 'pendente',
            accessToken,
            pixCode,
            gatewayPaymentId,
            customerId: customerId ? new Types.ObjectId(customerId) : null,
          },
          session,
        );

        // Dentro da transação: o uso do cupom não pode "vazar" se o pedido
        // não for gravado (era `void`, e um erro aqui passava despercebido).
        if (couponId) await this.coupons.incrementUsage(couponId, session);

        return created;
      } catch (err) {
        // Com sessão, o abort da transação já desfaz os débitos.
        if (!session) await this.rollbackStock(debited);
        throw err;
      }
    });

    // ── Efeitos colaterais: só DEPOIS do commit ──────────────────────────────
    // Ledger de estoque e e-mails não podem participar da transação (o ledger
    // faz leituras em lote e é best-effort; e-mail não tem rollback).
    await this.stock.recordSales(order.id, saleEntries);
    this.notifications.orderCreated(order);
    if (order.customerEmail) {
      const frontendUrl = this.config.get<string>('frontendUrl') ?? '';
      void this.mail.sendOrderConfirmation(order.customerEmail, {
        customerName: order.customerName,
        orderId: order.id,
        total: order.total,
        items: order.items.map(i => ({ name: i.name, quantity: i.quantity, unitPrice: i.unitPrice })),
        accessToken: order.accessToken,
        frontendUrl,
      });
    }
    return order;
  }

  /**
   * Código Pix do pedido: via Mercado Pago quando a loja configurou o gateway,
   * senão BR Code offline com a chave DA LOJA. Sem chave configurada devolve
   * vazio — gerar com chave de fallback faria o pagamento cair na conta errada.
   */
  private async resolvePixCharge(input: {
    settings: {
      paymentGateway?: string;
      mercadoPagoAccessToken?: string;
      pixKey?: string;
      pixReceiverName?: string;
      pixCity?: string;
    };
    amount: number;
    accessToken: string;
    customerName: string;
    customerEmail: string;
  }): Promise<{ pixCode: string; gatewayPaymentId: string | null }> {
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

    const mpToken = settings.mercadoPagoAccessToken ?? '';
    const useMp = settings.paymentGateway === 'mercadopago' && Boolean(mpToken);
    if (!useMp) return { pixCode: buildOfflinePix(), gatewayPaymentId: null };

    try {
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
      return { pixCode: mpResult.pixCode, gatewayPaymentId: mpResult.paymentId };
    } catch {
      // Fallback silencioso para BR Code offline se o MP falhar.
      return { pixCode: buildOfflinePix(), gatewayPaymentId: null };
    }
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
    orders: OrderDocument[];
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
    // O estado ANTERIOR decide se o estoque volta: só devolvemos na transição
    // para "cancelado", e uma única vez (recancelar não pode inflar o estoque).
    const before = await this.safeFindById(id);
    const updated = await this.repo.updateStatus(id, status);
    if (!updated) throw new NotFoundException('Pedido não encontrado.');

    if (status === 'cancelado' && before && before.status !== 'cancelado') {
      await this.restoreStock(updated);
    }

    await this.audit.record({
      action: 'order.status_changed',
      actor,
      ip,
      entity: 'order',
      entityId: updated.id as string,
      changedFields: ['status'],
      summary: `Pedido de ${updated.customerName}: ${
        STATUS_LABELS[before?.status ?? ''] ?? before?.status ?? '—'
      } → ${STATUS_LABELS[status] ?? status}`,
    });

    this.notifications.orderStatusChanged(updated);
    if (updated.customerEmail && status !== 'pendente') {
      const frontendUrl = this.config.get<string>('frontendUrl') ?? '';
      void this.mail.sendOrderStatusChanged(updated.customerEmail, {
        customerName: updated.customerName,
        orderId: updated.id,
        status,
        statusLabel: STATUS_LABELS[status] ?? status,
        accessToken: updated.accessToken,
        frontendUrl,
      });
    }
    return updated;
  }

  /**
   * Atualiza o status a partir do webhook do gateway. O `external_reference`
   * enviado ao MP é o `accessToken` do pedido (o pedido ainda não tem id no
   * momento da criação do pagamento) — a busca é por ele.
   */
  async updateStatusByGatewayReference(
    externalReference: string,
    status: OrderStatus,
    gatewayPaymentId: string,
  ): Promise<void> {
    const order = await this.repo.findByAccessToken(externalReference);
    if (!order) return;
    if (order.status === status) return;
    await this.repo.updateGatewayPaymentId(order.id, gatewayPaymentId);
    await this.updateStatus(order.id, status);
  }

  async exportCsv(): Promise<string> {
    const orders = await this.repo.findAll();
    const header = [
      'ID', 'Data', 'Cliente', 'Email', 'Telefone',
      'Método', 'Status', 'Subtotal (R$)', 'Desconto (R$)',
      'Frete (R$)', 'Cartão (R$)', 'Total (R$)', 'Produtos',
    ].join(';');

    const rows = orders.map((o) => {
      const fmt = (v: number) => (v / 100).toFixed(2).replace('.', ',');
      const products = o.items.map(i => `${i.name} x${i.quantity}`).join(' | ');
      return [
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
      ].map(v => `"${String(v).replace(/"/g, '""')}"`).join(';');
    });

    return [header, ...rows].join('\n');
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

  /**
   * Devolve ao catálogo os itens de um pedido cancelado. Sem isto, cancelar um
   * pedido deixava o estoque debitado para sempre — a loja "perdia" produtos a
   * cada cancelamento e passava a recusar vendas de itens que tinha em mãos.
   * Best-effort: uma falha aqui não desfaz o cancelamento (já comunicado ao
   * cliente), mas fica registrada para conferência manual.
   */
  private async restoreStock(order: OrderDocument): Promise<void> {
    await Promise.all(
      order.items.map((item) =>
        this.products
          .decrementStock(item.productId, -item.quantity)
          .catch(() => null),
      ),
    );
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
}
