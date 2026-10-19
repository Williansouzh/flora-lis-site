import { Logger } from '@nestjs/common';
import { MercadoPagoService } from './mercadopago.service';

describe('MercadoPagoService', () => {
  const originalFetch = global.fetch;
  let service: MercadoPagoService;
  let fetchMock: jest.Mock;

  beforeEach(() => {
    service = new MercadoPagoService();
    fetchMock = jest.fn();
    global.fetch = fetchMock;
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  const response = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });

  it('cria Pix em reais com referência e chave idempotente estáveis', async () => {
    fetchMock.mockResolvedValue(response({
      id: 123, status: 'pending',
      point_of_interaction: {
        transaction_data: { qr_code: 'pix-code', qr_code_base64: 'base64' },
      },
    }));

    await expect(service.createPixPayment('token', {
      amount: 12550,
      orderId: 'order-1',
      customerName: 'Ana Silva',
      customerEmail: 'ana@example.com',
      storeName: 'Flora Muito Longa e Elegante LTDA',
      notificationUrl: 'https://api.example.com/webhook?tenant=flora',
    })).resolves.toEqual({
      paymentId: '123', pixCode: 'pix-code', qrCodeBase64: 'base64', status: 'pending',
    });

    const options = fetchMock.mock.calls[0][1];
    const payload = JSON.parse(options.body as string);
    expect(options.headers).toEqual(expect.objectContaining({
      Authorization: 'Bearer token', 'X-Idempotency-Key': 'order-order-1',
    }));
    expect(payload).toEqual(expect.objectContaining({
      transaction_amount: 125.5,
      external_reference: 'order-1',
      notification_url: 'https://api.example.com/webhook?tenant=flora',
      payer: { email: 'ana@example.com', first_name: 'Ana', last_name: 'Silva' },
      statement_descriptor: 'Flora Muito Longa e El',
    }));
  });

  it('aplica defaults seguros para comprador, descrição e QR ausente', async () => {
    fetchMock.mockResolvedValue(response({ id: 1, status: 'pending' }));
    const result = await service.createPixPayment('token', {
      amount: 100, orderId: 'o1', customerName: 'Ana', customerEmail: '',
    });
    const payload = JSON.parse(fetchMock.mock.calls[0][1].body as string);

    expect(result.pixCode).toBe('');
    expect(payload.payer).toEqual({
      email: 'cliente@floruna.com.br', first_name: 'Ana', last_name: '-',
    });
    expect(payload.description).toBe('Pedido Floruna');
    expect(payload).not.toHaveProperty('notification_url');
  });

  it('propaga mensagem sanitizada do corpo quando criação Pix é recusada', async () => {
    fetchMock.mockResolvedValue(response({ message: 'payer inválido' }, 400));
    await expect(service.createPixPayment('token', {
      amount: 100, orderId: 'o1', customerName: 'Ana', customerEmail: 'a@b.com',
    })).rejects.toThrow('payer inválido');
  });

  it('cria preferência convertendo itens e preservando URLs de retorno', async () => {
    fetchMock.mockResolvedValue(response({ id: 'pref-1', init_point: 'https://mp/checkout' }));
    const backUrls = { success: 'https://ok', failure: 'https://fail', pending: 'https://wait' };

    await expect(service.createCheckoutProPreference('token', {
      items: [{ title: 'Rosas', unitPrice: 12990, quantity: 2 }],
      orderId: 'order-1', customerEmail: '', backUrls,
    })).resolves.toEqual({ preferenceId: 'pref-1', checkoutUrl: 'https://mp/checkout' });
    const payload = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(payload).toEqual(expect.objectContaining({
      items: [{ title: 'Rosas', unit_price: 129.9, quantity: 2, currency_id: 'BRL' }],
      payer: { email: 'cliente@floruna.com.br' }, external_reference: 'order-1',
      back_urls: backUrls, auto_return: 'approved',
    }));
  });

  it('põe o nome da LOJA no descritor da fatura, não uma marca fixa', async () => {
    fetchMock.mockResolvedValue(response({ id: 'pref-1', init_point: 'https://mp/checkout' }));

    await service.createCheckoutProPreference('token', {
      items: [{ title: 'Rosas', unitPrice: 1000, quantity: 1 }],
      orderId: 'order-1', customerEmail: 'a@b.com', storeName: 'Jardim Secreto',
      backUrls: { success: 'ok', failure: 'fail', pending: 'wait' },
    });
    const payload = JSON.parse(fetchMock.mock.calls[0][1].body as string);

    expect(payload.statement_descriptor).toBe('Jardim Secreto');
  });

  it('recusa erro na criação de preferência', async () => {
    fetchMock.mockResolvedValue(response({ error: 'invalid_items' }, 422));
    await expect(service.createCheckoutProPreference('token', {
      items: [], orderId: 'o1', customerEmail: 'a@b.com',
      backUrls: { success: 'ok', failure: 'fail', pending: 'wait' },
    })).rejects.toThrow('invalid_items');
  });

  it('consulta pagamento e converte o valor para centavos', async () => {
    fetchMock.mockResolvedValue(response({
      id: 99, status: 'approved', external_reference: 'order-1', transaction_amount: 72.35,
    }));
    await expect(service.getPaymentInfo('token', '99')).resolves.toEqual({
      id: '99', status: 'approved', orderId: 'order-1', transactionAmount: 7235,
    });
  });

  it('usa valor zero e recusa consulta inválida', async () => {
    fetchMock.mockResolvedValueOnce(response({ id: 99, status: 'pending' }));
    await expect(service.getPaymentInfo('token', '99')).resolves.toEqual(expect.objectContaining({
      transactionAmount: 0,
    }));
    fetchMock.mockResolvedValueOnce(response({}, 500));
    await expect(service.getPaymentInfo('token', '99'))
      .rejects.toThrow('Erro ao consultar pagamento.');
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

  it('faz reembolso parcial com corpo e chave idempotente', async () => {
    fetchMock.mockResolvedValue(response({ id: 'r1', status: 'approved', amount: 30.5 }));
    await expect(service.refundPaymentPartial('token', 'pay/1', 3050, 'partial-1'))
      .resolves.toEqual({ refundId: 'r1', status: 'approved', amount: 3050 });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.mercadopago.com/v1/payments/pay%2F1/refunds',
      expect.objectContaining({
        method: 'POST', body: JSON.stringify({ amount: 30.5 }),
        headers: expect.objectContaining({ 'X-Idempotency-Key': 'partial-1' }),
      }),
    );
  });

  it('prioriza descrição da causa quando reembolso parcial é recusado', async () => {
    fetchMock.mockResolvedValue(response({ cause: [{ description: 'amount invalid' }] }, 400));
    await expect(service.refundPaymentPartial('token', 'p1', 100, 'key'))
      .rejects.toThrow('amount invalid');
  });

  it.each([
    [{ id: 1, status: 'pending', amount: 10 }, /ainda não foi aprovado/],
    [{ id: 1, status: 'approved', amount: 9 }, /valor reembolsado.*divergente/i],
    [{ status: 'approved', amount: 10 }, /não retornou o ID/],
  ])('valida invariantes da resposta de reembolso: %p', async (body, error) => {
    fetchMock.mockResolvedValue(response(body));
    await expect(service.refundPayment('token', 'p1', 'key', 1000))
      .rejects.toThrow(error);
  });

  it('recusa falha que não representa reembolso já existente', async () => {
    fetchMock.mockResolvedValue(response({ error: 'forbidden' }, 403));
    await expect(service.refundPayment('token', 'p1', 'key', 1000))
      .rejects.toThrow('forbidden');
  });

  it('falha fechado quando não consegue confirmar reembolso existente', async () => {
    fetchMock
      .mockResolvedValueOnce(response({ error: 'charge_already_refunded' }, 400))
      .mockResolvedValueOnce(response({ message: 'lookup offline' }, 503));
    await expect(service.refundPayment('token', 'p1', 'key', 1000))
      .rejects.toThrow('lookup offline');
  });
});
