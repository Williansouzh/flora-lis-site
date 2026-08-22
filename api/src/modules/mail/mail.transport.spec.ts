import { ConfigService } from '@nestjs/config';
import { runWithTenant } from 'src/common/tenant-context';
import type { MailMessage, MailQueue } from './mail.queue';
import { MailTransport } from './mail.transport';
import { tenantStoreFixture } from 'src/common/tenant-context.fixture';

const config = (values: Record<string, unknown>) => ({ get: (key: string) => values[key] }) as ConfigService;

describe('MailTransport', () => {
  function build(queue: Partial<MailQueue> = { isEnabled: false }) {
    const transport = new MailTransport(config({ smtpHost: 'smtp.test', smtpFrom: 'Platform <no@reply.test>' }), queue as MailQueue);
    const sendMail = jest.fn().mockResolvedValue(undefined);
    (transport as unknown as { transporter: unknown }).transporter = { sendMail };
    return { transport, sendMail };
  }

  it('is fail-closed when SMTP is absent', async () => {
    const transport = new MailTransport(config({}), { isEnabled: false } as MailQueue);
    expect(transport.isEnabled).toBe(false);
    await expect(transport.send('a@test', 'Subject', '<p>x</p>')).resolves.toBeUndefined();
  });

  it('uses configured defaults and sends inline without a queue', async () => {
    const { transport, sendMail } = build();
    await transport.send('a@test', 'Subject', '<p>x</p>');
    expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({ from: 'Platform <no@reply.test>', to: 'a@test' }));
  });

  it('renders a sanitized tenant name over the platform-authorized address', async () => {
    const { transport, sendMail } = build();
    await runWithTenant(tenantStoreFixture({ tenantId: 't1', slug: 'loja', name: ' "Loja<\\>" ', plan: 'pro' }),
      () => transport.send('a@test', 'Subject', '<p>x</p>'));
    expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({ from: '"Loja" <no@reply.test>' }));
  });

  it('enqueues non-strict mail and falls back inline when Redis fails', async () => {
    const add = jest.fn<Promise<void>, [MailMessage]>().mockResolvedValueOnce().mockRejectedValueOnce('offline');
    const { transport, sendMail } = build({ isEnabled: true, add });
    await transport.send('a@test', 'First', 'x');
    expect(sendMail).not.toHaveBeenCalled();
    await transport.send('a@test', 'Second', 'x');
    expect(sendMail).toHaveBeenCalledTimes(1);
  });

  it('bypasses the queue for strict mail and propagates SMTP failure', async () => {
    const add = jest.fn(); const { transport, sendMail } = build({ isEnabled: true, add });
    sendMail.mockRejectedValue(new Error('smtp offline'));
    await expect(transport.send('a@test', 'Subject', 'x', true)).rejects.toThrow('smtp offline');
    expect(add).not.toHaveBeenCalled();
  });

  it('swallows best-effort SMTP failures', async () => {
    const { transport, sendMail } = build(); sendMail.mockRejectedValue(new Error('smtp offline'));
    await expect(transport.send('a@test', 'Subject', 'x')).resolves.toBeUndefined();
  });

  it('registers a strict queue worker only when enabled', async () => {
    let handler: ((message: MailMessage) => Promise<void>) | undefined;
    const process = jest.fn((value) => { handler = value; });
    const { transport, sendMail } = build({ isEnabled: true, process });
    transport.onModuleInit(); expect(process).toHaveBeenCalledTimes(1);
    sendMail.mockRejectedValue(new Error('smtp offline'));
    await expect(handler?.({ from: 'x', to: 'a@test', subject: 's', html: 'h' })).rejects.toThrow('smtp offline');
    const disabled = build({ isEnabled: false, process }); disabled.transport.onModuleInit();
    expect(process).toHaveBeenCalledTimes(1);
  });
});
