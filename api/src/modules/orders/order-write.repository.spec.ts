import { OrderWriteRepository } from './order-write.repository';

function fluent(result: unknown = null) {
  return { exec: jest.fn().mockResolvedValue(result) };
}

function setup() {
  const model = {
    create: jest.fn(),
    updateOne: jest.fn(),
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
});
