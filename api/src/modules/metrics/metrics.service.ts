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
    cogs: number;
    profit: number;
    margin: number; // fração (0–1)
  };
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

    const [sales, byStatus, movements, inventory, expiring] = await Promise.all([
      this.salesAgg(since),
      this.ordersByStatusAgg(),
      this.movementsAgg(since),
      this.inventoryAgg(),
      this.expiringAgg(expiryHorizon),
    ]);

    const profit = sales.revenue - sales.cogs;
    return {
      period: { days, since: since.toISOString() },
      sales: {
        orders: sales.orders,
        revenue: sales.revenue,
        cogs: sales.cogs,
        profit,
        margin: sales.revenue > 0 ? profit / sales.revenue : 0,
      },
      movements,
      inventory,
      expiring,
      ordersByStatus: byStatus,
    };
  }

  private async salesAgg(since: Date) {
    const [row] = await this.orders.aggregate<{
      orders: number;
      revenue: number;
      cogs: number;
    }>([
      { $match: { createdAt: { $gte: since }, status: { $ne: 'cancelado' } } },
      {
        $facet: {
          totals: [
            { $unwind: '$items' },
            {
              $group: {
                _id: null,
                revenue: {
                  $sum: { $multiply: ['$items.unitPrice', '$items.quantity'] },
                },
                cogs: {
                  $sum: {
                    $multiply: [
                      { $ifNull: ['$items.unitCost', 0] },
                      '$items.quantity',
                    ],
                  },
                },
              },
            },
          ],
          count: [{ $count: 'orders' }],
        },
      },
      {
        $project: {
          orders: { $ifNull: [{ $arrayElemAt: ['$count.orders', 0] }, 0] },
          revenue: { $ifNull: [{ $arrayElemAt: ['$totals.revenue', 0] }, 0] },
          cogs: { $ifNull: [{ $arrayElemAt: ['$totals.cogs', 0] }, 0] },
        },
      },
    ]);
    return row ?? { orders: 0, revenue: 0, cogs: 0 };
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
      { $match: { createdAt: { $gte: since }, status: { $ne: 'cancelado' } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'America/Sao_Paulo' } },
          revenue: { $sum: '$total' },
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
