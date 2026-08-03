import { MailService } from './mail.service';
import type { MailTransport } from './mail.transport';

describe('MailService facade', () => {
  const send = jest.fn().mockResolvedValue(undefined);
  const transport = { isEnabled: true, send } as unknown as MailTransport;
  const service = new MailService(transport);

  beforeEach(() => send.mockClear());

  it('exposes transport availability', () => expect(service.isEnabled).toBe(true));

  it('renders and delegates lifecycle mail', async () => {
    await service.sendWelcome('owner@test', { name: 'Ana', storeName: 'Loja', setupUrl: 'https://app.test/setup' });
    expect(send).toHaveBeenCalledWith('owner@test', expect.stringContaining('Loja'), expect.stringContaining('Configurar minha loja'));
  });

  it('preserves strict delivery for outbox messages', async () => {
    await service.sendOrderStatusChanged('customer@test', {
      customerName: 'Bia', orderId: 'o1', status: 'entregue', statusLabel: 'Entregue',
      accessToken: 'tok', frontendUrl: 'https://loja.test',
    }, true);
    expect(send).toHaveBeenCalledWith('customer@test', expect.stringContaining('Entregue'), expect.any(String), true);
  });
});
