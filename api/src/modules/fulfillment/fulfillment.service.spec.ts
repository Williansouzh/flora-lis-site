import { ConflictException, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import type { OutboxRepository } from '../outbox/outbox.repository';
import type { StateTransitionsRepository } from '../state-transitions/state-transitions.repository';
import type { FulfillmentRepository } from './fulfillment.repository';
import { FulfillmentService } from './fulfillment.service';
import type { FulfillmentDocument } from './schemas/fulfillment.schema';

const ID = new Types.ObjectId('507f1f77bcf86cd799439011');
const ORDER_ID = new Types.ObjectId('507f1f77bcf86cd799439022');
const TASK_ID = new Types.ObjectId('507f1f77bcf86cd799439033');

function doc(overrides: Record<string, unknown> = {}) {
  return {
    _id: ID,
    orderId: ORDER_ID,
    method: 'entrega',
    state: 'scheduled',
    version: 2,
    lines: [{ productId: 'p1', name: 'Rosas', quantity: 1 }],
    promise: null,
    scheduledFor: null,
    ...overrides,
  } as unknown as FulfillmentDocument;
}

function build() {
  const repo = {
    ensure: jest
      .fn()
      .mockResolvedValue({ fulfillment: doc({ state: 'unassigned' }), created: true }),
    findById: jest.fn().mockResolvedValue(doc()),
    findByOrder: jest.fn().mockResolvedValue(doc()),
    list: jest.fn().mockResolvedValue([doc()]),
    transition: jest
      .fn()
      .mockImplementation((_id, _from, to: string) =>
        Promise.resolve(doc({ state: to, version: 3 })),
      ),
    createTask: jest.fn().mockResolvedValue({ _id: TASK_ID }),
    findOpenTask: jest.fn().mockResolvedValue(null),
    listTasks: jest.fn().mockResolvedValue([]),
    closeTask: jest.fn().mockResolvedValue({ _id: TASK_ID }),
  } as unknown as FulfillmentRepository;
  const transitions = {
    findByIdempotencyKey: jest.fn().mockResolvedValue(null),
    create: jest.fn().mockResolvedValue({}),
  } as unknown as StateTransitionsRepository;
  const outbox = {
    enqueue: jest.fn().mockResolvedValue(undefined),
  } as unknown as OutboxRepository;
  const service = new FulfillmentService(repo, transitions, outbox);
  return { service, repo, transitions, outbox };
}

const COMMAND = {
  targetState: 'out_for_delivery' as const,
  idempotencyKey: 'dispatch-1',
  actorType: 'user' as const,
  actorId: 'user-1',
  actorRole: 'gerente',
};

describe('FulfillmentService.createForOrder', () => {
  it('cria uma execução por pedido e publica o evento', async () => {
    const { service, outbox } = build();

    await service.createForOrder({
      orderId: String(ORDER_ID),
      method: 'entrega',
      lines: [{ productId: 'p1', name: 'Rosas', quantity: 1 }],
      promise: { date: '2030-05-12', window: 'manha', zoneName: 'Centro', fee: 1500 },
    });

    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'fulfillment.created' }),
      undefined,
    );
  });

  it('replay do checkout não cria uma segunda execução', async () => {
    const { service, repo, outbox } = build();
    (repo.ensure as jest.Mock).mockResolvedValue({
      fulfillment: doc(),
      created: false,
    });

    await service.createForOrder({
      orderId: String(ORDER_ID),
      method: 'entrega',
      lines: [],
      promise: null,
    });

    expect(outbox.enqueue).not.toHaveBeenCalled();
  });
});

describe('FulfillmentService.transition', () => {
  it('despacha, abre a tarefa de entrega e registra a trilha', async () => {
    const { service, repo, transitions, outbox } = build();

    await service.transition(String(ID), { ...COMMAND, courier: 'João' });

    expect(repo.transition).toHaveBeenCalledWith(
      ID,
      ['scheduled'],
      'out_for_delivery',
      2,
      expect.objectContaining({ dispatchedAt: expect.any(Date) }),
      undefined,
    );
    expect(repo.createTask).toHaveBeenCalledWith(
      expect.objectContaining({ courier: 'João', state: 'open' }),
      undefined,
    );
    expect(transitions.create).toHaveBeenCalledWith(
      expect.objectContaining({
        aggregateType: 'fulfillment',
        fromState: 'scheduled',
        toState: 'out_for_delivery',
      }),
      undefined,
    );
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'fulfillment.dispatched' }),
      undefined,
    );
  });

  it('replay da mesma chave devolve o estado sem repetir efeito', async () => {
    const { service, repo, transitions, outbox } = build();
    (transitions.findByIdempotencyKey as jest.Mock).mockResolvedValue({
      id: 'transition-1',
    });

    await service.transition(String(ID), COMMAND);

    expect(repo.transition).not.toHaveBeenCalled();
    expect(outbox.enqueue).not.toHaveBeenCalled();
  });

  it('retirada não sai para entrega', async () => {
    const { service, repo } = build();
    (repo.findById as jest.Mock).mockResolvedValue(doc({ method: 'retirada' }));

    await expect(service.transition(String(ID), COMMAND)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('transição impossível é recusada com os dois estados', async () => {
    const { service, repo } = build();
    (repo.findById as jest.Mock).mockResolvedValue(doc({ state: 'delivered' }));
    (repo.transition as jest.Mock).mockResolvedValue(null);

    await expect(service.transition(String(ID), COMMAND)).rejects.toThrow(
      'delivered',
    );
  });

  it('entrega concluída fecha a tarefa aberta', async () => {
    const { service, repo } = build();
    (repo.findById as jest.Mock).mockResolvedValue(
      doc({ state: 'out_for_delivery' }),
    );
    (repo.findOpenTask as jest.Mock).mockResolvedValue({ _id: TASK_ID });

    await service.transition(String(ID), {
      ...COMMAND,
      targetState: 'delivered',
      idempotencyKey: 'deliver-1',
    });

    expect(repo.closeTask).toHaveBeenCalledWith(
      TASK_ID,
      'delivered',
      '',
      undefined,
    );
  });

  it('falha guarda o motivo na execução e na tarefa', async () => {
    const { service, repo } = build();
    (repo.findById as jest.Mock).mockResolvedValue(
      doc({ state: 'out_for_delivery' }),
    );
    (repo.findOpenTask as jest.Mock).mockResolvedValue({ _id: TASK_ID });

    await service.transition(String(ID), {
      ...COMMAND,
      targetState: 'failed',
      idempotencyKey: 'fail-1',
      reason: 'ninguém em casa',
    });

    expect(repo.transition).toHaveBeenCalledWith(
      ID,
      ['scheduled', 'out_for_delivery'],
      'failed',
      2,
      { failureReason: 'ninguém em casa' },
      undefined,
    );
    expect(repo.closeTask).toHaveBeenCalledWith(
      TASK_ID,
      'failed',
      'ninguém em casa',
      undefined,
    );
  });

  it('despacho repetido não abre uma segunda tarefa', async () => {
    const { service, repo } = build();
    (repo.findOpenTask as jest.Mock).mockResolvedValue({ _id: TASK_ID });

    await service.transition(String(ID), COMMAND);

    expect(repo.createTask).not.toHaveBeenCalled();
  });

  it('execução inexistente é 404', async () => {
    const { service, repo } = build();
    (repo.findById as jest.Mock).mockResolvedValue(null);

    await expect(service.transition(String(ID), COMMAND)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('versão disputada é relida antes de desistir', async () => {
    const { service, repo } = build();
    (repo.transition as jest.Mock)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(doc({ state: 'out_for_delivery', version: 4 }));
    (repo.findById as jest.Mock)
      .mockResolvedValueOnce(doc())
      .mockResolvedValueOnce(doc({ version: 3 }));

    await expect(service.transition(String(ID), COMMAND)).resolves.toMatchObject(
      { state: 'out_for_delivery' },
    );
    expect(repo.transition).toHaveBeenCalledTimes(2);
  });
});
