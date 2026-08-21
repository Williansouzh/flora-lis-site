import { OrderWriteRepository } from './order-write.repository';

function fluent(result: unknown = null) {
  return { exec: jest.fn().mockResolvedValue(result) };
}

interface QueryChain {
  sort: jest.Mock;
  limit: jest.Mock;
  exec: jest.Mock;
}

/** Encadeamento de leitura: `find().sort().limit().exec()`. */
function fluentQuery(result: unknown[] = []): QueryChain {
  const chain: QueryChain = {
    sort: jest.fn(() => chain),
    limit: jest.fn(() => chain),
    exec: jest.fn().mockResolvedValue(result),
  };
  return chain;
}

function setup() {
  const model = {
    create: jest.fn(),
    updateOne: jest.fn(),
    find: jest.fn(),
    findOneAndUpdate: jest.fn(),
    findByIdAndUpdate: jest.fn(),
  };
  return { repository: new OrderWriteRepository(model as never), model };
}

describe('OrderWriteRepository', () => {
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-08-03T12:00:00.000Z'));
  });

  afterEach(() => jest.useRealTimers());

  it.each([undefined, { id: 'session-1' }])('creates through the session-safe array overload', async (session) => {
    const { repository, model } = setup();
    const order = { id: 'order-1' };
    model.create.mockResolvedValue([order]);

    await expect(repository.create({ customerName: 'Ana' }, session as never)).resolves.toBe(order);
    expect(model.create).toHaveBeenCalledWith(
      [{ customerName: 'Ana' }],
      { session },
    );
  });

  it('marks abandoned-order recovery at the current instant', async () => {
    const { repository, model } = setup();
    model.updateOne.mockReturnValue(fluent());

    await repository.markRecoverySent('order-1');

    expect(model.updateOne).toHaveBeenCalledWith(
      { _id: 'order-1' },
      { $set: { recoveryEmailSentAt: new Date('2026-08-03T12:00:00.000Z') } },
    );
  });

  it('blocks ordinary fulfillment transition while a refund is pending', async () => {
    const { repository, model } = setup();
    model.findOneAndUpdate.mockReturnValue(fluent({ id: 'order-1' }));
    const session = { id: 'session' } as never;

    await repository.transitionStatus('order-1', ['confirmado'], 'em_preparo', session);

    expect(model.findOneAndUpdate).toHaveBeenCalledWith(
      {
        _id: 'order-1',
        status: { $in: ['confirmado'] },
        $or: [
          { refundStatus: 'not_required' },
          { refundStatus: { $exists: false } },
        ],
      },
      { $set: { status: 'em_preparo' } },
      { new: false, session },
    );
  });

  it('allows cancellation to advance the refund workflow', async () => {
    const { repository, model } = setup();
    model.findOneAndUpdate.mockReturnValue(fluent(null));

    await repository.transitionStatus('order-1', ['pendente'], 'cancelado');

    expect(model.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: 'order-1', status: { $in: ['pendente'] } },
      { $set: { status: 'cancelado' } },
      { new: false, session: undefined },
    );
  });

  it.each([
    [['pending'], true],
    [['approved'], false],
  ] as const)('transitions payment from %p with legacy compatibility=%s', async (from, legacy) => {
    const { repository, model } = setup();
    model.findOneAndUpdate.mockReturnValue(fluent({ id: 'order-1' }));

    await repository.transitionPaymentStatus(
      'order-1', [...from], 'approved', 'gateway-1',
    );

    const filter = model.findOneAndUpdate.mock.calls[0][0];
    expect(filter.$or).toEqual([
      { paymentStatus: { $in: [...from] } },
      ...(legacy ? [{ paymentStatus: { $exists: false } }] : []),
    ]);
    expect(model.findOneAndUpdate.mock.calls[0].slice(1)).toEqual([
      { $set: { paymentStatus: 'approved', gatewayPaymentId: 'gateway-1' } },
      { new: false, session: undefined },
    ]);
  });

  it('carimba a data de entrega na única escrita que muda para entregue', async () => {
    const { repository, model } = setup();
    model.findOneAndUpdate.mockReturnValue(fluent({ id: 'order-1' }));

    await repository.transitionStatus('order-1', ['em_entrega'], 'entregue');

    // Derivar a entrega de `updatedAt` faria uma correção de endereço meses
    // depois reabrir prazo de avaliação e acúmulo de fidelidade.
    expect(model.findOneAndUpdate.mock.calls[0][1]).toEqual({
      $set: {
        status: 'entregue',
        deliveredAt: new Date('2026-08-03T12:00:00.000Z'),
      },
    });
  });

  it('só busca entrega antiga com e-mail, sem convite e sem apagamento LGPD', async () => {
    const { repository, model } = setup();
    const chain = fluentQuery([{ id: 'order-1' }]);
    model.find.mockReturnValue(chain);
    const cutoff = new Date('2026-07-27T12:00:00.000Z');

    await expect(repository.findAwaitingReviewInvite(cutoff, 10)).resolves.toEqual([
      { id: 'order-1' },
    ]);

    expect(model.find).toHaveBeenCalledWith({
      status: 'entregue',
      deliveredAt: { $ne: null, $lte: cutoff },
      reviewInviteSentAt: null,
      customerEmail: { $nin: [null, ''] },
      privacyErasedAt: null,
    });
    expect(chain.sort).toHaveBeenCalledWith({ deliveredAt: 1 });
    expect(chain.limit).toHaveBeenCalledWith(10);
  });

  it('sem limite explícito, o convite usa o teto padrão do lote', async () => {
    const { repository, model } = setup();
    const chain = fluentQuery([]);
    model.find.mockReturnValue(chain);

    await repository.findAwaitingReviewInvite(new Date());

    expect(chain.limit).toHaveBeenCalledWith(100);
  });

  it('registra o convite de avaliação no instante do envio', async () => {
    const { repository, model } = setup();
    model.updateOne.mockReturnValue(fluent());

    await repository.markReviewInviteSent('order-1');

    expect(model.updateOne).toHaveBeenCalledWith(
      { _id: 'order-1' },
      { $set: { reviewInviteSentAt: new Date('2026-08-03T12:00:00.000Z') } },
    );
  });

  it('varre entregues cujo acúmulo de fidelidade ainda não rodou', async () => {
    const { repository, model } = setup();
    model.find.mockReturnValue(fluentQuery([]));

    await repository.findAwaitingLoyaltyAccrual();

    expect(model.find).toHaveBeenCalledWith({
      status: 'entregue',
      loyaltyAccruedAt: null,
      customerEmail: { $nin: [null, ''] },
    });
  });

  it.each([
    ['claimLoyaltyAccrual', 'loyaltyAccruedAt'],
    ['claimLoyaltyReversal', 'loyaltyReversedAt'],
  ] as const)(
    '%s só deixa UM chamador vencer a corrida',
    async (method, field) => {
      const { repository, model } = setup();
      model.updateOne.mockReturnValue(fluent({ modifiedCount: 1 }));
      const session = { id: 'session' } as never;

      await expect(repository[method]('order-1', session)).resolves.toBe(true);

      expect(model.updateOne).toHaveBeenCalledWith(
        { _id: 'order-1', [field]: null },
        { $set: { [field]: new Date('2026-08-03T12:00:00.000Z') } },
        { session },
      );
    },
  );

  it.each(['claimLoyaltyAccrual', 'claimLoyaltyReversal'] as const)(
    '%s devolve false para quem perdeu a corrida',
    async (method) => {
      const { repository, model } = setup();
      model.updateOne.mockReturnValue(fluent({ modifiedCount: 0 }));

      await expect(repository[method]('order-1')).resolves.toBe(false);
    },
  );

  it('devolve o direito de acumular quando o crédito falha', async () => {
    const { repository, model } = setup();
    model.updateOne.mockReturnValue(fluent());

    await repository.releaseLoyaltyAccrual('order-1');

    // Sem isto, uma indisponibilidade momentânea queimaria o pedido e o
    // cliente nunca receberia o cashback daquela compra.
    expect(model.updateOne).toHaveBeenCalledWith(
      { _id: 'order-1' },
      { $set: { loyaltyAccruedAt: null } },
    );
  });

  it('persists a stable reconciliation issue in the supplied transaction', async () => {
    const { repository, model } = setup();
    model.findByIdAndUpdate.mockReturnValue(fluent({ id: 'order-1' }));
    const session = { id: 'session' } as never;

    await repository.markPaymentReconciliationIssue(
      'order-1', 'approved_after_order_cancelled', session,
    );

    expect(model.findByIdAndUpdate).toHaveBeenCalledWith(
      'order-1',
      { $set: { paymentReconciliationIssue: 'approved_after_order_cancelled' } },
      { new: true, session },
    );
  });

  it('congela a promessa de entrega com a versão do contrato', async () => {
    const { repository, model } = setup();
    const order = { id: 'order-1' };
    model.findByIdAndUpdate.mockReturnValue(fluent(order));
    const session = { id: 'session-1' } as never;
    const snapshot = { window: 'hoje', slot: 'tarde' };

    await expect(
      repository.attachPromiseSnapshot('order-1', snapshot, session),
    ).resolves.toBe(order);
    expect(model.findByIdAndUpdate).toHaveBeenCalledWith(
      'order-1',
      {
        $set: {
          promiseSnapshot: snapshot,
          promiseSnapshotVersion: 'delivery-promise/v1',
        },
      },
      { new: true, session },
    );
  });

  it('confirma pagamento manual sem carimbar referência de gateway', async () => {
    const { repository, model } = setup();
    const previous = { id: 'order-1', paymentStatus: 'pending' };
    model.findOneAndUpdate.mockReturnValue(fluent(previous));
    const session = { id: 'session-1' } as never;

    await expect(
      repository.confirmPaymentManually('order-1', session),
    ).resolves.toBe(previous);
    expect(model.findOneAndUpdate).toHaveBeenCalledWith(
      {
        _id: 'order-1',
        $or: [
          { paymentStatus: 'pending' },
          { paymentStatus: { $exists: false } },
        ],
      },
      { $set: { paymentStatus: 'approved' } },
      { new: false, session },
    );
  });
});
