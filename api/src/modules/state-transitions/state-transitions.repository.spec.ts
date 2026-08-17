import { StateTransitionsRepository } from './state-transitions.repository';

function setup() {
  const query = {
    session: jest.fn(),
    exec: jest.fn().mockResolvedValue(null),
  };
  const model = {
    findOne: jest.fn().mockReturnValue(query),
    create: jest.fn().mockResolvedValue([{ id: 'transition-1' }]),
  };
  return {
    repository: new StateTransitionsRepository(model as never),
    model,
    query,
  };
}

describe('StateTransitionsRepository', () => {
  it('busca replay pelo agregado e usa a sessão recebida', async () => {
    const { repository, model, query } = setup();
    const session = { id: 'session-1' } as never;

    await repository.findByIdempotencyKey(
      'order',
      'order-1',
      'command-1',
      session,
    );

    expect(model.findOne).toHaveBeenCalledWith({
      aggregateType: 'order',
      aggregateId: 'order-1',
      idempotencyKey: 'command-1',
    });
    expect(query.session).toHaveBeenCalledWith(session);
  });

  it('cria o fato append-only pela sobrecarga segura para transação', async () => {
    const { repository, model } = setup();
    const session = { id: 'session-1' } as never;
    const input = {
      aggregateType: 'order',
      aggregateId: 'order-1',
      fromState: 'pendente',
      toState: 'confirmado',
      expectedState: 'pendente',
      idempotencyKey: 'command-1',
      commandVersion: 'state-transition/v1' as const,
      actorType: 'system' as const,
      actorId: '',
      actorRole: '',
      reason: '',
      correlationId: 'command-1',
    };

    await expect(repository.create(input, session)).resolves.toEqual({
      id: 'transition-1',
    });
    expect(model.create).toHaveBeenCalledWith([input], { session });
  });
});
