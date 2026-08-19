import { OperationalMetricsService } from './operational-metrics.service';

describe('OperationalMetricsService', () => {
  it('separa erros do cliente e do servidor por rota', () => {
    const service = new OperationalMetricsService();
    for (const status of [201, 400, 503]) {
      service.requestStarted();
      service.requestCompleted('POST', '/api/orders', status, 10);
    }

    expect(service.snapshot().criticalFlows.checkout).toEqual(
      expect.objectContaining({
        count: 3,
        clientErrors: 1,
        serverErrors: 1,
        serverErrorRate: 0.3333,
      }),
    );
  });

  it('limita a cardinalidade sem perder a contagem total', () => {
    const service = new OperationalMetricsService();
    for (let index = 0; index < 250; index += 1) {
      service.requestStarted();
      service.requestCompleted('GET', `/api/resources/${index}`, 200, 1);
    }

    const snapshot = service.snapshot();
    expect(snapshot.routes.length).toBeLessThanOrEqual(200);
    expect(snapshot.routes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ method: 'OTHER', route: '/overflow' }),
      ]),
    );
    expect(snapshot.requests.total).toBe(250);
    expect(snapshot.requests.inFlight).toBe(0);
  });

  it('expõe falhas, recuperações e contingências de pagamento', () => {
    const service = new OperationalMetricsService();
    service.paymentInitializationFailed();
    service.paymentInitializationRecovered();
    service.paymentFallbackUsed();

    expect(service.snapshot().criticalFlows.paymentInitialization).toEqual({
      failures: 1,
      recoveries: 1,
      offlineFallbacks: 1,
    });
  });

  it('expõe bloqueios adaptativos de autenticação para alertas', () => {
    const service = new OperationalMetricsService();
    service.authLockoutTriggered();

    expect(service.snapshot().criticalFlows.authentication).toEqual({
      adaptiveLockouts: 1,
    });
  });

  it('conta falhas e divergências do ledger financeiro', () => {
    const service = new OperationalMetricsService();

    service.paymentLedgerWriteFailed();
    service.paymentLedgerDivergenceDetected();
    service.paymentLedgerDivergenceDetected();

    service.paymentLedgerManualConfirmationAlerted();

    expect(service.snapshot().criticalFlows.paymentLedger).toEqual({
      writeFailures: 1,
      divergences: 2,
      manualConfirmationAlerts: 1,
    });
  });

  it('conta falhas e divergências da projection de saldo', () => {
    const service = new OperationalMetricsService();

    service.stockBalanceWriteFailed();
    service.stockBalanceDivergenceDetected();
    service.stockReconciliationDiscrepancyFound(3);
    service.stockReservationExpired(2);
    service.stockAllocationFailed();

    expect(service.snapshot().criticalFlows.stockBalance).toEqual({
      writeFailures: 1,
      divergences: 1,
      reconciliationDiscrepancies: 3,
      reservationsExpired: 2,
      allocationFailures: 1,
    });
  });
});
