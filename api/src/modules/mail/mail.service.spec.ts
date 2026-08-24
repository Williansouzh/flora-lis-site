import { MailService } from './mail.service';
import type { MailTransport } from './mail.transport';
import type { RecipientLocaleService } from './recipient-locale.service';

describe('MailService facade', () => {
  const send = jest.fn().mockResolvedValue(undefined);
  const transport = { isEnabled: true, send } as unknown as MailTransport;
  /*
   * Sem preferência salva para ninguém: é o estado de toda loja hoje, e o que
   * garante que estes testes continuem lendo o idioma padrão da loja. Os
   * testes de idioma por destinatário ficam em `recipient-locale.service`.
   */
  const forCustomer = jest.fn().mockResolvedValue(null);
  const forOperator = jest.fn().mockResolvedValue(null);
  const recipients = {
    forCustomer,
    forOperator,
  } as unknown as RecipientLocaleService;
  const service = new MailService(transport, recipients);

  beforeEach(() => send.mockClear());

  it('exposes transport availability', () =>
    expect(service.isEnabled).toBe(true));

  it('renders and delegates lifecycle mail', async () => {
    await service.sendWelcome('owner@test', {
      name: 'Ana',
      storeName: 'Loja',
      setupUrl: 'https://app.test/setup',
    });
    expect(send).toHaveBeenCalledWith(
      'owner@test',
      expect.stringContaining('Loja'),
      expect.stringContaining('Configurar minha loja'),
    );
  });

  it('preserves strict delivery for outbox messages', async () => {
    await service.sendOrderStatusChanged(
      'customer@test',
      {
        customerName: 'Bia',
        orderId: 'o1',
        status: 'entregue',
        statusLabel: 'Entregue',
        accessToken: 'tok',
        frontendUrl: 'https://loja.test',
      },
      true,
    );
    expect(send).toHaveBeenCalledWith(
      'customer@test',
      expect.stringContaining('Entregue'),
      expect.any(String),
      true,
    );
  });
});
