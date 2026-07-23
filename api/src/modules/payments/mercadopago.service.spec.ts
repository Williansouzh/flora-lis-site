import { MercadoPagoService } from './mercadopago.service';

describe('MercadoPagoService — reembolsos', () => {
  const originalFetch = global.fetch;
  let service: MercadoPagoService;
  let fetchMock: jest.Mock;

  beforeEach(() => {
    service = new MercadoPagoService();
    fetchMock = jest.fn();
    global.fetch = fetchMock;
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  const response = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });

  it('faz reembolso integral com chave idempotente e valida o valor', async () => {
    fetchMock.mockResolvedValueOnce(
      response({ id: 901, status: 'approved', amount: 72 }),
    );

    await expect(
      service.refundPayment('token', '12345', 'refund-order-1', 7200),
    ).resolves.toEqual({
      refundId: '901',
      status: 'approved',
      amount: 7200,
    });

    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.mercadopago.com/v1/payments/12345/refunds',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          Authorization: 'Bearer token',
          'X-Idempotency-Key': 'refund-order-1',
        }),
      }),
    );
    expect(fetchMock.mock.calls[0][1]).not.toHaveProperty('body');
  });

  it('confirma no gateway quando a cobrança já estava reembolsada', async () => {
    fetchMock
      .mockResolvedValueOnce(
        response(
          {
            error: 'charge_already_refunded',
            cause: [{ code: 4296 }],
          },
          400,
        ),
      )
      .mockResolvedValueOnce(
        response([
          { id: 100, status: 'approved', amount: 30 },
          { id: 101, status: 'approved', amount: 42 },
        ]),
      );

    await expect(
      service.refundPayment('token', '12345', 'refund-order-1', 7200),
    ).resolves.toEqual({
      refundId: '101',
      status: 'approved',
      amount: 7200,
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][1].method).toBeUndefined();
  });

  it('rejeita confirmação com valor divergente', async () => {
    fetchMock.mockResolvedValueOnce(
      response({ id: 901, status: 'approved', amount: 71 }),
    );

    await expect(
      service.refundPayment('token', '12345', 'refund-order-1', 7200),
    ).rejects.toThrow(/valor reembolsado.*divergente/i);
  });
});
