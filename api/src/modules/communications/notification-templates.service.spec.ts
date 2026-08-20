import { NotificationTemplatesService } from './notification-templates.service';
import type { NotificationTemplatesRepository } from './notification-templates.repository';
import type { NotificationTemplateDocument } from './schemas/notification-template.schema';

function build() {
  const repo = {
    active: jest.fn(),
    versions: jest.fn(),
    find: jest.fn(),
    publish: jest.fn().mockImplementation((key, data) =>
      Promise.resolve({ key, version: 2, ...data }),
    ),
  } as unknown as NotificationTemplatesRepository;
  return { service: new NotificationTemplatesService(repo), repo };
}

const template = (subject: string, body: string) =>
  ({ subject, body }) as NotificationTemplateDocument;

describe('NotificationTemplatesService', () => {
  it('substitui as variáveis conhecidas', () => {
    const { service } = build();

    expect(
      service.render(
        template('Pedido — {{storeName}}', 'Olá, {{customerName}}. Total {{total}}.'),
        { storeName: 'Flora', customerName: 'Ana', total: 'R$ 150,00' },
      ),
    ).toEqual({
      subject: 'Pedido — Flora',
      body: 'Olá, Ana. Total R$ 150,00.',
    });
  });

  it('variável sem valor vira vazio, nunca chega crua ao cliente', () => {
    const { service } = build();

    const rendered = service.render(
      template('Oi', 'Olá, {{customerName}}. Status: {{statusLabel}}.'),
      { customerName: 'Ana' },
    );

    expect(rendered.body).toBe('Olá, Ana. Status: .');
    expect(rendered.body).not.toContain('{{');
  });

  it('publica a próxima versão quando as variáveis são válidas', async () => {
    const { service, repo } = build();

    await service.publish(
      'orderConfirmation',
      { subject: 'Recebemos — {{storeName}}', body: 'Olá, {{customerName}}.' },
      'user-1',
    );

    expect(repo.publish).toHaveBeenCalledWith(
      'orderConfirmation',
      expect.objectContaining({ subject: 'Recebemos — {{storeName}}' }),
      'user-1',
    );
  });

  it('recusa variável que a chave não oferece', async () => {
    const { service, repo } = build();

    await expect(
      service.publish(
        'orderConfirmation',
        { subject: 'Oi', body: 'Status: {{statusLabel}}' },
        'user-1',
      ),
    ).rejects.toThrow(/statusLabel/);
    expect(repo.publish).not.toHaveBeenCalled();
  });
});
