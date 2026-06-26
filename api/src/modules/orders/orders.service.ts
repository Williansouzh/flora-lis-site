import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Types } from 'mongoose';
import { ProductsRepository } from '../products/products.repository';
import { StockService, type SaleEntry } from '../stock/stock.service';
import { PixService } from '../payments/pix.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PickupPointsService } from '../pickup-points/pickup-points.service';
import { SettingsService } from '../settings/settings.service';
import { CreateOrderDto } from './dto/create-order.dto';
import {
  GiftCard,
  OrderDocument,
  OrderItem,
  OrderStatus,
  PickupSnapshot,
} from './schemas/order.schema';
import { OrdersRepository } from './orders.repository';

@Injectable()
export class OrdersService {
  constructor(
    private readonly repo: OrdersRepository,
    private readonly products: ProductsRepository,
    private readonly stock: StockService,
    private readonly pix: PixService,
    private readonly notifications: NotificationsService,
    private readonly pickupPoints: PickupPointsService,
    private readonly settingsService: SettingsService,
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

    // Cartão (opcional) — taxa vem das configurações do BD, nunca do cliente.
    const giftCard: GiftCard | null = dto.giftCard
      ? {
          message: dto.giftCard.message,
          from: dto.giftCard.from ?? '',
          to: dto.giftCard.to ?? '',
        }
      : null;
    const giftCardFee = giftCard
      ? await this.settingsService.getGiftCardPrice()
      : 0;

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
      const effective = product.discountPrice ?? product.price;
      subtotal += product.price * requested.quantity;
      total += effective * requested.quantity;
      items.push({
        productId: product.id,
        name: product.name,
        unitPrice: effective,
        unitCost: product.cost ?? 0,
        quantity: requested.quantity,
      });
    }

    // Baixa de estoque atômica com compensação em caso de falha.
    const debited: { id: string; quantity: number }[] = [];
    const saleEntries: SaleEntry[] = [];
    for (const { requested, product } of resolved) {
      const updated = await this.products.decrementStock(
        requested.productId,
        requested.quantity,
      );
      if (!updated) {
        await this.rollbackStock(debited);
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

    try {
      const grandTotal = total + giftCardFee;
      const accessToken = randomUUID();
      const { brcode } = this.pix.buildCharge({
        amount: grandTotal,
        txid: accessToken.replace(/-/g, ''),
      });
      const order = await this.repo.create({
        items,
        subtotal,
        discount: subtotal - total,
        giftCardFee,
        total: grandTotal,
        customerName: dto.customerName,
        customerPhone: dto.customerPhone,
        deliveryMethod,
        address,
        pickupPoint,
        giftCard,
        deliveryDate: dto.deliveryDate?.trim() ? dto.deliveryDate : null,
        paymentMethod: 'pix',
        status: 'pendente',
        accessToken,
        pixCode: brcode,
        customerId: customerId ? new Types.ObjectId(customerId) : null,
      });
      // Registra as saídas no ledger (best-effort, não falha o pedido).
      await this.stock.recordSales(order.id, saleEntries);
      this.notifications.orderCreated(order);
      return order;
    } catch (err) {
      await this.rollbackStock(debited);
      throw err;
    }
  }

  findAll(): Promise<OrderDocument[]> {
    return this.repo.findAll();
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

  async updateStatus(id: string, status: OrderStatus): Promise<OrderDocument> {
    const updated = await this.repo.updateStatus(id, status);
    if (!updated) throw new NotFoundException('Pedido não encontrado.');
    this.notifications.orderStatusChanged(updated);
    return updated;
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
}
