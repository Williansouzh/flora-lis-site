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
});
