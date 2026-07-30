import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Order, OrderDocument } from '../orders/schemas/order.schema';
import { Product, ProductDocument } from '../products/schemas/product.schema';
import {
  StockMovement,
  StockMovementDocument,
} from '../stock/schemas/stock-movement.schema';
import { StockLot, StockLotDocument } from '../stock/schemas/stock-lot.schema';
import { Review, ReviewDocument } from '../reviews/schemas/review.schema';

export interface StockMetrics {
  period: { days: number; since: string };
  sales: {
    orders: number;
    revenue: number;
    grossRevenue: number;
    discounts: number;
    refunds: number;
    cogs: number;
    profit: number;
    margin: number; // fração (0–1)
    averageTicket: number;
    itemsPerOrder: number;
    previousRevenue: number;
    revenueChange: number;
  };
  salesByOrigin: Record<string, { orders: number; revenue: number }>;
  salesByPayment: Record<string, { orders: number; revenue: number }>;
  topProducts: { productId: string; name: string; units: number; revenue: number; profit: number }[];
  movements: { entrada: number; venda: number; perda: number; ajuste: number };
  inventory: {
    products: number;
    units: number;
    valuationCost: number;
    valuationRetail: number;
    lowStock: number;
    outOfStock: number;
  };
  expiring: { lots: number; units: number };
  ordersByStatus: Record<string, number>;
}

/**
 * Números públicos da vitrine. Todos DERIVADOS do banco da própria loja — nada
 * aqui é constante de template. Prova social inventada é o tipo de coisa que
 * destrói a confiança quando um cliente percebe, e num SaaS o número falso
 * apareceria idêntico na vitrine de todas as floriculturas.
 */
export interface StorefrontStats {
  /** Pedidos efetivamente ENTREGUES (não "criados"). */
  deliveredOrders: number;
  /** Clientes distintos que já receberam um pedido. */
  customersServed: number;
  /** Produtos ativos no catálogo. */
  activeProducts: number;
  /** Média e volume das avaliações APROVADAS. */
  rating: { average: number; count: number };
}

/**
 * KPIs de estoque/vendas derivados via aggregation pipelines (cálculo no banco,
 * não na aplicação). As consultas são independentes e rodam em paralelo.
 */
@Injectable()
export class MetricsService {
  constructor(
    @InjectModel(Order.name) private readonly orders: Model<OrderDocument>,
    @InjectModel(Product.name) private readonly products: Model<ProductDocument>,
    @InjectModel(StockMovement.name)
    private readonly movements: Model<StockMovementDocument>,
    @InjectModel(StockLot.name) private readonly lots: Model<StockLotDocument>,
    @InjectModel(Review.name) private readonly reviews: Model<ReviewDocument>,
  ) {}

  /**
   * Números da vitrine, escopados no tenant pelo plugin do Mongoose.
   *
   * Três consultas, não cinco: pedidos entregues e clientes distintos saem do
   * MESMO pipeline. É leitura de página pública, então o custo por render
   * importa.
   */
  async storefrontStats(): Promise<StorefrontStats> {
    const [orders, activeProducts, rating] = await Promise.all([
      this.orders.aggregate<{ delivered: number; customers: number }>([
        { $match: { status: 'entregue' } },
        // Agrupa por telefone para contar PESSOAS, não pedidos: o cliente
        // recorrente é a mesma pessoa, e somar pedidos infla "clientes
        // atendidos" — seria o mesmo tipo de mentira que estamos evitando.
        { $group: { _id: '$customerPhone', pedidos: { $sum: 1 } } },
        {
          $group: {
            _id: null,
            delivered: { $sum: '$pedidos' },
            customers: { $sum: 1 },
          },
        },
      ]),
      this.products.countDocuments({ isActive: true }),
      this.reviews.aggregate<{ average: number; count: number }>([
        { $match: { isApproved: true } },
        { $group: { _id: null, average: { $avg: '$rating' }, count: { $sum: 1 } } },
      ]),
    ]);

    return {
      deliveredOrders: orders[0]?.delivered ?? 0,
      customersServed: orders[0]?.customers ?? 0,
      activeProducts,
      rating: {
        average: rating[0] ? Math.round(rating[0].average * 10) / 10 : 0,
        count: rating[0]?.count ?? 0,
      },
    };
  }

  async overview(days: number): Promise<StockMetrics> {
    const since = new Date();
    since.setDate(since.getDate() - days);
    const expiryHorizon = new Date();
    expiryHorizon.setDate(expiryHorizon.getDate() + 7);

    const previousSince = new Date(since);
    previousSince.setDate(previousSince.getDate() - days);
    const [sales, previous, byStatus, movements, inventory, expiring, origins, payments, topProducts] = await Promise.all([
      this.salesAgg(since),
      this.salesAgg(previousSince, since),
      this.ordersByStatusAgg(),
      this.movementsAgg(since),
      this.inventoryAgg(),
      this.expiringAgg(expiryHorizon),
      this.breakdownAgg(since, 'origin'),
      this.breakdownAgg(since, 'paymentMethod'),
      this.topProductsAgg(since),
    ]);

    const profit = sales.revenue - sales.cogs;
    const revenueChange = previous.revenue > 0
      ? (sales.revenue - previous.revenue) / previous.revenue
      : sales.revenue > 0 ? 1 : 0;
    return {
      period: { days, since: since.toISOString() },
      sales: {
        orders: sales.orders,
        revenue: sales.revenue,
        grossRevenue: sales.grossRevenue,
        discounts: sales.discounts,
        refunds: sales.refunds,
        cogs: sales.cogs,
        profit,
        margin: sales.revenue > 0 ? profit / sales.revenue : 0,
        averageTicket: sales.orders > 0 ? Math.round(sales.revenue / sales.orders) : 0,
        itemsPerOrder: sales.orders > 0 ? sales.units / sales.orders : 0,
        previousRevenue: previous.revenue,
        revenueChange,
      },
      salesByOrigin: origins,
      salesByPayment: payments,
      topProducts,
      movements,
      inventory,
      expiring,
      ordersByStatus: byStatus,
    };
  }

  private async salesAgg(since: Date, before?: Date) {
    const [row] = await this.orders.aggregate<{
      orders: number;
      revenue: number;
      cogs: number;
      grossRevenue: number;
      discounts: number;
      refunds: number;
      units: number;
    }>([
      { $match: {
        createdAt: { $gte: since, ...(before ? { $lt: before } : {}) },
        status: { $ne: 'cancelado' },
        paymentStatus: 'approved',
      } },
      {
        $facet: {
          totals: [
            {
              $group: {
                _id: null,
                grossRevenue: { $sum: '$subtotal' },
                discounts: { $sum: { $ifNull: ['$discount', 0] } },
                refunds: { $sum: { $ifNull: ['$refundedAmount', 0] } },
                revenue: { $sum: { $subtract: ['$total', { $ifNull: ['$refundedAmount', 0] }] } },
              },
            },
          ],
          itemTotals: [
            { $unwind: '$items' },
            { $group: {
              _id: null,
              units: { $sum: '$items.quantity' },
              cogs: { $sum: { $multiply: [{ $ifNull: ['$items.unitCost', 0] }, '$items.quantity'] } },
            } },
          ],
          count: [{ $count: 'orders' }],
        },
      },
      {
        $project: {
          orders: { $ifNull: [{ $arrayElemAt: ['$count.orders', 0] }, 0] },
          revenue: { $ifNull: [{ $arrayElemAt: ['$totals.revenue', 0] }, 0] },
          grossRevenue: { $ifNull: [{ $arrayElemAt: ['$totals.grossRevenue', 0] }, 0] },
          discounts: { $ifNull: [{ $arrayElemAt: ['$totals.discounts', 0] }, 0] },
          refunds: { $ifNull: [{ $arrayElemAt: ['$totals.refunds', 0] }, 0] },
          cogs: { $ifNull: [{ $arrayElemAt: ['$itemTotals.cogs', 0] }, 0] },
          units: { $ifNull: [{ $arrayElemAt: ['$itemTotals.units', 0] }, 0] },
        },
      },
    ]);
    return row ?? { orders: 0, revenue: 0, grossRevenue: 0, discounts: 0, refunds: 0, cogs: 0, units: 0 };
  }

  private async breakdownAgg(since: Date, field: 'origin' | 'paymentMethod') {
    const rows = await this.orders.aggregate<{ _id: string; orders: number; revenue: number }>([
      { $match: { createdAt: { $gte: since }, status: { $ne: 'cancelado' }, paymentStatus: 'approved' } },
      { $group: {
        _id: `$${field}`,
        orders: { $sum: 1 },
        revenue: { $sum: { $subtract: ['$total', { $ifNull: ['$refundedAmount', 0] }] } },
      } },
      { $sort: { revenue: -1 } },
    ]);
    return Object.fromEntries(rows.map((row) => [row._id || 'não informado', { orders: row.orders, revenue: row.revenue }]));
  }

  private async topProductsAgg(since: Date) {
    return this.orders.aggregate<{ productId: string; name: string; units: number; revenue: number; profit: number }>([
      { $match: { createdAt: { $gte: since }, status: { $ne: 'cancelado' }, paymentStatus: 'approved' } },
      { $unwind: '$items' },
      { $group: {
        _id: '$items.productId',
        name: { $first: '$items.name' },
        units: { $sum: '$items.quantity' },
        revenue: { $sum: { $multiply: ['$items.unitPrice', '$items.quantity'] } },
        cost: { $sum: { $multiply: [{ $ifNull: ['$items.unitCost', 0] }, '$items.quantity'] } },
      } },
      { $project: { _id: 0, productId: '$_id', name: 1, units: 1, revenue: 1, profit: { $subtract: ['$revenue', '$cost'] } } },
      { $sort: { revenue: -1 } },
      { $limit: 10 },
    ]);
  }

  private async ordersByStatusAgg(): Promise<Record<string, number>> {
    const rows = await this.orders.aggregate<{ _id: string; n: number }>([
      { $group: { _id: '$status', n: { $sum: 1 } } },
    ]);
    return Object.fromEntries(rows.map((r) => [r._id, r.n]));
  }

  private async movementsAgg(since: Date) {
    const rows = await this.movements.aggregate<{ _id: string; units: number }>([
      { $match: { createdAt: { $gte: since } } },
      { $group: { _id: '$type', units: { $sum: { $abs: '$delta' } } } },
    ]);
    const base = { entrada: 0, venda: 0, perda: 0, ajuste: 0 };
    for (const r of rows) {
      if (r._id in base) base[r._id as keyof typeof base] = r.units;
    }
    return base;
  }

  private async inventoryAgg() {
    const [row] = await this.products.aggregate<{
      products: number;
      units: number;
      valuationCost: number;
      valuationRetail: number;
      lowStock: number;
      outOfStock: number;
    }>([
      {
        $group: {
          _id: null,
          products: { $sum: 1 },
          units: { $sum: '$stock' },
          valuationCost: {
            $sum: { $multiply: ['$stock', { $ifNull: ['$cost', 0] }] },
          },
          valuationRetail: {
            $sum: {
              $multiply: ['$stock', { $ifNull: ['$discountPrice', '$price'] }],
            },
          },
          lowStock: {
            $sum: {
              $cond: [{ $lte: ['$stock', '$lowStockThreshold'] }, 1, 0],
            },
          },
          outOfStock: { $sum: { $cond: [{ $eq: ['$stock', 0] }, 1, 0] } },
        },
      },
    ]);
    return (
      row ?? {
        products: 0,
        units: 0,
        valuationCost: 0,
        valuationRetail: 0,
        lowStock: 0,
        outOfStock: 0,
      }
    );
  }

  private async expiringAgg(horizon: Date) {
    const [row] = await this.lots.aggregate<{ lots: number; units: number }>([
      { $match: { quantity: { $gt: 0 }, expiresAt: { $ne: null, $lte: horizon } } },
      { $group: { _id: null, lots: { $sum: 1 }, units: { $sum: '$quantity' } } },
    ]);
    return row ? { lots: row.lots, units: row.units } : { lots: 0, units: 0 };
  }

  /** Faturamento diário agregado (para gráfico de área). */
  async dailyRevenue(days: number): Promise<{ date: string; revenue: number; orders: number }[]> {
    const since = new Date();
    since.setDate(since.getDate() - days + 1);
    since.setHours(0, 0, 0, 0);

    const rows = await this.orders.aggregate<{ date: string; revenue: number; orders: number }>([
      { $match: { createdAt: { $gte: since }, status: { $ne: 'cancelado' }, paymentStatus: 'approved' } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'America/Sao_Paulo' } },
          revenue: { $sum: { $subtract: ['$total', { $ifNull: ['$refundedAmount', 0] }] } },
          orders: { $sum: 1 },
        },
      },
      { $project: { _id: 0, date: '$_id', revenue: 1, orders: 1 } },
      { $sort: { date: 1 } },
    ]);

    // Preenche dias sem pedidos com zero para o gráfico ficar contínuo.
    const map = new Map(rows.map((r) => [r.date, r]));
    const result: { date: string; revenue: number; orders: number }[] = [];
    const d = new Date(since);
    const today = new Date();
    today.setHours(23, 59, 59, 999);
    while (d <= today) {
      const key = d.toISOString().slice(0, 10);
      result.push(map.get(key) ?? { date: key, revenue: 0, orders: 0 });
      d.setDate(d.getDate() + 1);
    }
    return result;
  }
}
