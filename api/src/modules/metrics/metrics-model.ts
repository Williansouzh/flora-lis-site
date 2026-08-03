export interface StockMetrics {
  period: { days: number; since: string };
  sales: {
    orders: number; revenue: number; grossRevenue: number; discounts: number; refunds: number;
    cogs: number; profit: number; margin: number; averageTicket: number; itemsPerOrder: number;
    previousRevenue: number; revenueChange: number;
  };
  salesByOrigin: Record<string, { orders: number; revenue: number }>;
  salesByPayment: Record<string, { orders: number; revenue: number }>;
  topProducts: { productId: string; name: string; units: number; revenue: number; profit: number }[];
  movements: { entrada: number; venda: number; perda: number; ajuste: number };
  inventory: { products: number; units: number; valuationCost: number; valuationRetail: number; lowStock: number; outOfStock: number };
  expiring: { lots: number; units: number };
  ordersByStatus: Record<string, number>;
}

export interface StorefrontStats {
  deliveredOrders: number; customersServed: number; activeProducts: number;
  rating: { average: number; count: number };
}

export interface SalesAggregate {
  orders: number; revenue: number; grossRevenue: number; discounts: number;
  refunds: number; cogs: number; units: number;
}

export function salesSummary(current: SalesAggregate, previous: SalesAggregate): StockMetrics['sales'] {
  const profit = current.revenue - current.cogs;
  const revenueChange = previous.revenue > 0
    ? (current.revenue - previous.revenue) / previous.revenue
    : current.revenue > 0 ? 1 : 0;
  return {
    orders: current.orders, revenue: current.revenue, grossRevenue: current.grossRevenue,
    discounts: current.discounts, refunds: current.refunds, cogs: current.cogs, profit,
    margin: current.revenue > 0 ? profit / current.revenue : 0,
    averageTicket: current.orders > 0 ? Math.round(current.revenue / current.orders) : 0,
    itemsPerOrder: current.orders > 0 ? current.units / current.orders : 0,
    previousRevenue: previous.revenue, revenueChange,
  };
}

export function storefrontSummary(
  orders: { delivered: number; customers: number } | undefined,
  activeProducts: number,
  rating: { average: number; count: number } | undefined,
): StorefrontStats {
  return {
    deliveredOrders: orders?.delivered ?? 0,
    customersServed: orders?.customers ?? 0,
    activeProducts,
    rating: { average: rating ? Math.round(rating.average * 10) / 10 : 0, count: rating?.count ?? 0 },
  };
}

export interface DailyRevenue { date: string; revenue: number; orders: number }

export function fillDailyRevenue(rows: DailyRevenue[], since: Date, until: Date): DailyRevenue[] {
  const byDate = new Map(rows.map((row) => [row.date, row]));
  const result: DailyRevenue[] = [];
  const cursor = new Date(since);
  while (cursor <= until) {
    const date = cursor.toISOString().slice(0, 10);
    result.push(byDate.get(date) ?? { date, revenue: 0, orders: 0 });
    cursor.setDate(cursor.getDate() + 1);
  }
  return result;
}

export function emptySalesAggregate(): SalesAggregate {
  return { orders: 0, revenue: 0, grossRevenue: 0, discounts: 0, refunds: 0, cogs: 0, units: 0 };
}
