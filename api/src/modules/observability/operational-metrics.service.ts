import { Injectable } from '@nestjs/common';

const MAX_TRACKED_ROUTES = 200;
const OVERFLOW_ROUTE = 'OTHER /overflow';

interface MutableRouteMetric {
  method: string;
  route: string;
  count: number;
  clientErrors: number;
  serverErrors: number;
  totalDurationMs: number;
  maxDurationMs: number;
}

export interface RouteMetricSnapshot {
  method: string;
  route: string;
  count: number;
  clientErrors: number;
  serverErrors: number;
  serverErrorRate: number;
  averageDurationMs: number;
  maxDurationMs: number;
}

@Injectable()
export class OperationalMetricsService {
  private readonly startedAt = new Date();
  private readonly routes = new Map<string, MutableRouteMetric>();
  private totalRequests = 0;
  private inFlight = 0;
  private serverErrors = 0;
  private clientErrors = 0;
  private paymentInitializationFailures = 0;
  private paymentInitializationRecoveries = 0;
  private paymentFallbacks = 0;
  private authLockouts = 0;
  private paymentLedgerWriteFailures = 0;
  private paymentLedgerDivergences = 0;
  private paymentLedgerManualAlerts = 0;
  private stockBalanceWriteFailures = 0;
  private stockBalanceDivergences = 0;
  private stockReconciliationDiscrepancies = 0;
  private stockReservationsExpired = 0;
  private stockAllocationFailures = 0;

  authLockoutTriggered(): void {
    this.authLockouts += 1;
  }

  paymentInitializationFailed(): void {
    this.paymentInitializationFailures += 1;
  }

  paymentInitializationRecovered(): void {
    this.paymentInitializationRecoveries += 1;
  }

  paymentFallbackUsed(): void {
    this.paymentFallbacks += 1;
  }

  /** Escrita best-effort do ledger financeiro que não pôde ser persistida. */
  paymentLedgerWriteFailed(): void {
    this.paymentLedgerWriteFailures += 1;
  }

  /** Ledger e projeção legada de `Order` discordaram. */
  paymentLedgerDivergenceDetected(): void {
    this.paymentLedgerDivergences += 1;
  }

  /** Pix da loja aguardando confirmação humana há tempo demais (D-010). */
  paymentLedgerManualConfirmationAlerted(): void {
    this.paymentLedgerManualAlerts += 1;
  }

  /** Projection de saldo não pôde ser escrita (a venda seguiu mesmo assim). */
  stockBalanceWriteFailed(): void {
    this.stockBalanceWriteFailures += 1;
  }

  /** Saldo projetado discorda do ledger ou recusou um delta. */
  stockBalanceDivergenceDetected(): void {
    this.stockBalanceDivergences += 1;
  }

  /** Diferenças registradas por uma conferência de estoque (D-011). */
  stockReconciliationDiscrepancyFound(count = 1): void {
    this.stockReconciliationDiscrepancies += count;
  }

  /** Reservas que venceram sem virar saída — fluxo que morreu no meio. */
  stockReservationExpired(count = 1): void {
    this.stockReservationsExpired += count;
  }

  /** Saída sem cobertura de lote: FEFO não conseguiu alocar (D-011). */
  stockAllocationFailed(): void {
    this.stockAllocationFailures += 1;
  }

  requestStarted(): void {
    this.totalRequests += 1;
    this.inFlight += 1;
  }

  requestCompleted(
    method: string,
    route: string,
    statusCode: number,
    durationMs: number,
  ): void {
    this.inFlight = Math.max(0, this.inFlight - 1);
    if (statusCode >= 500) this.serverErrors += 1;
    else if (statusCode >= 400) this.clientErrors += 1;

    let key = `${method} ${route}`;
    if (
      !this.routes.has(key) &&
      this.routes.size >= MAX_TRACKED_ROUTES - 1
    ) {
      key = OVERFLOW_ROUTE;
    }

    const metric = this.routes.get(key) ?? {
      method: key === OVERFLOW_ROUTE ? 'OTHER' : method,
      route: key === OVERFLOW_ROUTE ? '/overflow' : route,
      count: 0,
      clientErrors: 0,
      serverErrors: 0,
      totalDurationMs: 0,
      maxDurationMs: 0,
    };

    metric.count += 1;
    if (statusCode >= 500) metric.serverErrors += 1;
    else if (statusCode >= 400) metric.clientErrors += 1;
    metric.totalDurationMs += durationMs;
    metric.maxDurationMs = Math.max(metric.maxDurationMs, durationMs);
    this.routes.set(key, metric);
  }

  snapshot() {
    const routes = [...this.routes.values()]
      .map((metric) => this.toSnapshot(metric))
      .sort((left, right) => right.count - left.count);
    const memory = process.memoryUsage();

    return {
      scope: 'process',
      note: 'Contadores reiniciam quando o processo da API reinicia.',
      startedAt: this.startedAt.toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
      requests: {
        total: this.totalRequests,
        inFlight: this.inFlight,
        clientErrors: this.clientErrors,
        serverErrors: this.serverErrors,
      },
      criticalFlows: {
        authentication: {
          adaptiveLockouts: this.authLockouts,
        },
        checkout: this.findRoute(routes, 'POST', '/api/orders'),
        paymentWebhook: this.findRoute(
          routes,
          'POST',
          '/api/payments/webhook',
        ),
        paymentInitialization: {
          failures: this.paymentInitializationFailures,
          recoveries: this.paymentInitializationRecoveries,
          offlineFallbacks: this.paymentFallbacks,
        },
        paymentLedger: {
          writeFailures: this.paymentLedgerWriteFailures,
          divergences: this.paymentLedgerDivergences,
          manualConfirmationAlerts: this.paymentLedgerManualAlerts,
        },
        stockBalance: {
          writeFailures: this.stockBalanceWriteFailures,
          divergences: this.stockBalanceDivergences,
          reconciliationDiscrepancies: this.stockReconciliationDiscrepancies,
          reservationsExpired: this.stockReservationsExpired,
          allocationFailures: this.stockAllocationFailures,
        },
      },
      memoryBytes: {
        rss: memory.rss,
        heapUsed: memory.heapUsed,
        heapTotal: memory.heapTotal,
      },
      routes,
    };
  }

  private findRoute(
    routes: RouteMetricSnapshot[],
    method: string,
    route: string,
  ): RouteMetricSnapshot | null {
    return (
      routes.find(
        (metric) => metric.method === method && metric.route === route,
      ) ?? null
    );
  }

  private toSnapshot(metric: MutableRouteMetric): RouteMetricSnapshot {
    return {
      method: metric.method,
      route: metric.route,
      count: metric.count,
      clientErrors: metric.clientErrors,
      serverErrors: metric.serverErrors,
      serverErrorRate: Number(
        (metric.serverErrors / metric.count).toFixed(4),
      ),
      averageDurationMs: Number(
        (metric.totalDurationMs / metric.count).toFixed(2),
      ),
      maxDurationMs: Number(metric.maxDurationMs.toFixed(2)),
    };
  }
}
