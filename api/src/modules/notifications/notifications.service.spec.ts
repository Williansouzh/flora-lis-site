import { Logger } from '@nestjs/common';
import { runWithTenant } from 'src/common/tenant-context';
import { NotificationsService } from './notifications.service';
import { ConsoleNotificationChannel } from './channels/console.channel';
import type {
  NotificationChannel,
  NotificationEvent,
} from './notification.types';

function order(overrides: Record<string, unknown> = {}) {
  return {
    id: 'ord_1',
    customerName: 'Ana',
    total: 12990,
    status: 'confirmado',
    items: [{}, {}],
    ...overrides,
  } as never;
}

function capture() {
  const sent: NotificationEvent[] = [];
  const channel: NotificationChannel = {
    name: 'spy',
    send: (event) => {
      sent.push(event);
      return Promise.resolve();
    },
  };
  return { sent, service: new NotificationsService([channel]) };
}

/*
 * O tenant não é decoração nestes testes: é dele que saem idioma, moeda e
 * fuso. Sem ele o contexto cai nos defaults, que é justamente o caminho que
 * NÃO queremos exercitar por acidente.
 */
function asStore<T>(
  fn: () => T,
  tenant: Record<string, unknown> = {
    defaultLocale: 'pt-BR',
    currency: 'BRL',
    name: 'Flora & Lis',
  },
): T {
  return runWithTenant(tenant as never, fn);
}

describe('NotificationsService', () => {
  it('despacha dados, não frases prontas', async () => {
    const { sent, service } = capture();
    await asStore(() => service.orderCreated(order()));

    expect(sent[0]).toMatchObject({
      type: 'order.created',
      orderId: 'ord_1',
      params: { customerName: 'Ana', itemCount: 2 },
    });
    // Nenhum texto renderizado viaja no evento — quem escreve é o canal.
    expect(sent[0]).not.toHaveProperty('title');
    expect(sent[0]).not.toHaveProperty('message');
  });

  it('formata o total na moeda da loja, não em BRL cravado', async () => {
    const { sent, service } = capture();
    await asStore(() => service.orderCreated(order()), {
      defaultLocale: 'en-US',
      currency: 'USD',
      name: 'Flora & Lis',
    });

    expect(sent[0].params.total).toContain('$');
    expect(sent[0].params.total).toContain('129.90');
  });

  it('traduz o rótulo do status pelo catálogo', async () => {
    const { sent, service } = capture();
    await asStore(() =>
      service.orderStatusChanged(order(), 'em_entrega' as never),
    );
    expect(sent[0].params.status).toBe('Em entrega');
  });

  /*
   * Status novo no enum e ainda sem rótulo no catálogo não pode derrubar a
   * notificação: o valor cru é feio, o pedido preso na fila é pior.
   */
  it('cai no valor cru para um status sem rótulo', async () => {
    const { sent, service } = capture();
    await asStore(() =>
      service.orderStatusChanged(order(), 'aguardando_retirada' as never),
    );
    expect(sent[0].params.status).toBe('orderStatusLabel.aguardando_retirada');
  });

  it('reúne as falhas de todos os canais em um erro só', async () => {
    const boom: NotificationChannel = {
      name: 'boom',
      send: () => Promise.reject(new Error('sem rede')),
    };
    const ok: NotificationChannel = {
      name: 'ok',
      send: () => Promise.resolve(),
    };
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

    await expect(
      asStore(() => new NotificationsService([boom, ok]).orderCreated(order())),
    ).rejects.toThrow('1 canal(is) de notificação falharam.');
  });
});

describe('ConsoleNotificationChannel', () => {
  it('escreve título e mensagem no idioma do contexto', async () => {
    const log = jest
      .spyOn(Logger.prototype, 'log')
      .mockImplementation(() => undefined);
    const { sent, service } = capture();
    await asStore(() => service.orderCreated(order()));

    await new ConsoleNotificationChannel().send(sent[0]);

    const line = log.mock.calls.at(-1)?.[0] as string;
    expect(line).toContain('Novo pedido recebido');
    expect(line).toContain('Ana');
    expect(line).toContain('2 itens');
    expect(line).toContain('ord_1');
  });

  it('não quebra com um tipo que ainda não tem mensagem', async () => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const { sent, service } = capture();
    await asStore(() => service.orderCreated(order()));

    const unknown = { ...sent[0], type: 'order.exploded' as never };
    await expect(
      new ConsoleNotificationChannel().send(unknown),
    ).resolves.toBeUndefined();
  });
});
