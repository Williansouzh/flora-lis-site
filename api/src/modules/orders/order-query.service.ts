import { Readable } from 'node:stream';
import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Types } from 'mongoose';
import {
  currentTenant,
  TenantContextMissingError,
} from 'src/common/tenant-context';
import type { ApiEntity } from 'src/common/schema.helpers';
import { Order, OrderDocument, OrderStatus } from './schemas/order.schema';
import { OrdersRepository } from './orders.repository';
import { ORDER_STATUS_LABELS } from './order-status.constants';

/** Leituras de pedidos: painel, cliente, página pública e exportação CSV. */
@Injectable()
export class OrderQueryService {
  constructor(private readonly repo: OrdersRepository) {}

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
    if (
      !order ||
      order.accessToken !== token ||
      (order.publicAccessExpiresAt ??
        new Date(order.createdAt.getTime() + 90 * 24 * 60 * 60 * 1000)
      ).getTime() <= Date.now()
    ) {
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
        o.paymentMethod,
        ORDER_STATUS_LABELS[o.status] ?? o.status,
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

  private async safeFindById(id: string): Promise<OrderDocument | null> {
    if (!Types.ObjectId.isValid(id)) return null;
    return this.repo.findById(id);
  }
}
