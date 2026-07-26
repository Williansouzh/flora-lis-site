import { ConfigService } from '@nestjs/config';
import { MailService } from './mail.service';
import type { MailQueue, MailMessage } from './mail.queue';

/**
 * Roteamento do envio: avisos em massa (throwOnFailure=false) vão para a fila
 * quando ela existe; transacionais do outbox (throwOnFailure=true) vão sempre
 * síncronos; e uma falha de enfileiramento cai no envio inline.
 */
describe('MailService — roteamento fila vs. inline', () => {
  const config = {
    get: (k: string) =>
      ({ smtpHost: 'smtp.exemplo.com', smtpFrom: 'Loja <no@reply.com>' })[k],
  } as unknown as ConfigService;

  function build(queue: Partial<MailQueue>) {
    const service = new MailService(config, queue as MailQueue);
    const sendMail = jest.fn().mockResolvedValue(undefined);
    // Substitui o transporter real por um espião (sem tocar em SMTP de verdade).
    (service as unknown as { transporter: unknown }).transporter = { sendMail };
    return { service, sendMail };
  }

  it('enfileira avisos (throwOnFailure=false) quando a fila está ativa', async () => {
    const add = jest.fn<Promise<void>, [MailMessage]>().mockResolvedValue();
    const { service, sendMail } = build({ isEnabled: true, add });

    await service.sendWelcome('cliente@ex.com', { name: 'Ana', storeName: 'Loja', setupUrl: 'https://loja.ex/comecar' });

    expect(add).toHaveBeenCalledTimes(1);
    expect(add.mock.calls[0][0]).toMatchObject({ to: 'cliente@ex.com' });
    expect(sendMail).not.toHaveBeenCalled();
  });

  it('envia inline quando a fila está desabilitada', async () => {
    const add = jest.fn<Promise<void>, [MailMessage]>();
    const { service, sendMail } = build({ isEnabled: false, add });

    await service.sendWelcome('cliente@ex.com', { name: 'Ana', storeName: 'Loja', setupUrl: 'https://loja.ex/comecar' });

    expect(add).not.toHaveBeenCalled();
    expect(sendMail).toHaveBeenCalledTimes(1);
  });

  it('cai no inline se o enfileiramento falhar', async () => {
    const add = jest
      .fn<Promise<void>, [MailMessage]>()
      .mockRejectedValue(new Error('redis fora do ar'));
    const { service, sendMail } = build({ isEnabled: true, add });

    await service.sendWelcome('cliente@ex.com', { name: 'Ana', storeName: 'Loja', setupUrl: 'https://loja.ex/comecar' });

    expect(add).toHaveBeenCalledTimes(1);
    expect(sendMail).toHaveBeenCalledTimes(1); // fallback inline
  });

  it('e-mail transacional do outbox (throwOnFailure=true) NÃO usa a fila', async () => {
    const add = jest.fn<Promise<void>, [MailMessage]>().mockResolvedValue();
    const { service, sendMail } = build({ isEnabled: true, add });

    await service.sendOrderConfirmation(
      'cliente@ex.com',
      {
        customerName: 'Ana',
        orderId: 'o1',
        total: 1000,
        items: [{ name: 'Buquê', quantity: 1, unitPrice: 1000 }],
        accessToken: 'tok',
        frontendUrl: 'https://loja.ex',
      },
      true,
    );

    expect(add).not.toHaveBeenCalled();
    expect(sendMail).toHaveBeenCalledTimes(1);
  });
});
