import { OrderPaymentInitializationRepository } from './order-payment-initialization.repository';

function fluent(result: unknown = null) {
  const query: Record<string, jest.Mock> = {};
  for (const method of ['sort', 'limit']) query[method] = jest.fn().mockReturnValue(query);
  query.exec = jest.fn().mockResolvedValue(result);
  return query;
}

function setup() {
  const model = {
    findOneAndUpdate: jest.fn(),
    findByIdAndUpdate: jest.fn(),
    find: jest.fn(),
  };
  return {
    repository: new OrderPaymentInitializationRepository(model as never),
    model,
  };
}

describe('OrderPaymentInitializationRepository', () => {
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-08-03T12:00:00.000Z'));
  });

  afterEach(() => jest.useRealTimers());

  it.each([false, true])('claims initialization atomically (force=%s)', async (force) => {
    const { repository, model } = setup();
    model.findOneAndUpdate.mockReturnValue(fluent({ id: 'order-1' }));
    const leaseUntil = new Date('2026-08-03T12:01:00.000Z');

    await repository.claim('order-1', leaseUntil, force);

    const [filter, update, options] = model.findOneAndUpdate.mock.calls[0];
    expect(filter._id).toBe('order-1');
    expect(filter.$and).toHaveLength(force ? 3 : 4);
    if (!force) {
      expect(filter.$and[3]).toEqual({
        $or: [
          { paymentInitializationNextAttemptAt: null },
          { paymentInitializationNextAttemptAt: { $exists: false } },
          { paymentInitializationNextAttemptAt: { $lte: new Date('2026-08-03T12:00:00.000Z') } },
        ],
      });
    }
    expect(update).toEqual({
      $set: {
        paymentInitializationStatus: 'processing',
        paymentInitializationLeaseUntil: leaseUntil,
        paymentInitializationNextAttemptAt: null,
      },
      $inc: { paymentInitializationAttempts: 1 },
    });
    expect(options).toEqual({ new: true });
  });

  it('defaults claim to backoff-aware mode', async () => {
    const { repository, model } = setup();
    model.findOneAndUpdate.mockReturnValue(fluent(null));

    await repository.claim('order-1', new Date('2026-08-03T12:01:00.000Z'));

    expect(model.findOneAndUpdate.mock.calls[0][0].$and).toHaveLength(4);
  });

  it.each([
    [undefined, ''],
    ['offline fallback', 'offline fallback'],
  ])('completes initialization with fallback reason %p', async (fallbackReason, expected) => {
    const { repository, model } = setup();
    model.findOneAndUpdate.mockReturnValue(fluent({ id: 'order-1' }));

    await repository.complete('order-1', {
      pixCode: 'pix',
      gatewayPaymentId: null,
      paymentRail: 'pix_offline',
      fallbackUsed: true,
      fallbackReason,
    });

    expect(model.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: 'order-1', paymentInitializationStatus: 'processing' },
      { $set: expect.objectContaining({
        paymentInitializationStatus: 'ready',
        paymentInitializationLastError: expected,
        paymentReconciliationIssue: null,
      }) },
      { new: true },
    );
  });

  it('records retryable initialization failure', async () => {
    const { repository, model } = setup();
    model.findOneAndUpdate.mockReturnValue(fluent(null));
    const retryAt = new Date('2026-08-03T12:05:00.000Z');

    await repository.fail('order-1', 'gateway down', retryAt);

    expect(model.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: 'order-1', paymentInitializationStatus: 'processing' },
      { $set: {
        paymentInitializationStatus: 'failed',
        paymentInitializationLeaseUntil: null,
        paymentInitializationNextAttemptAt: retryAt,
        paymentInitializationLastError: 'gateway down',
        paymentReconciliationIssue: 'payment_initialization_failed',
      } },
      { new: true },
    );
  });

  it('selects stale or retryable initializations with default and explicit limits', async () => {
    const { repository, model } = setup();
    const query = fluent([]);
    model.find.mockReturnValue(query);

    await repository.findDue();
    await repository.findDue(7);

    expect(model.find).toHaveBeenCalledWith({
      $or: [
        {
          paymentInitializationStatus: 'pending',
          createdAt: { $lte: new Date('2026-08-03T11:59:30.000Z') },
        },
        {
          paymentInitializationStatus: 'failed',
          paymentInitializationNextAttemptAt: { $lte: new Date('2026-08-03T12:00:00.000Z') },
        },
        {
          paymentInitializationStatus: 'processing',
          paymentInitializationLeaseUntil: { $lte: new Date('2026-08-03T12:00:00.000Z') },
        },
      ],
    });
    expect(query.limit).toHaveBeenNthCalledWith(1, 25);
    expect(query.limit).toHaveBeenNthCalledWith(2, 7);
  });

  it('selects pending gateway payments for reconciliation', async () => {
    const { repository, model } = setup();
    const query = fluent([]);
    model.find.mockReturnValue(query);

    await repository.findReconciliationDue();
    await repository.findReconciliationDue(9);

    expect(model.find).toHaveBeenCalledWith(expect.objectContaining({
      gatewayPaymentId: { $type: 'string', $ne: '' },
      createdAt: { $lte: new Date('2026-08-03T11:58:00.000Z') },
      $and: expect.arrayContaining([
        { $or: [{ paymentStatus: 'pending' }, { paymentStatus: { $exists: false } }] },
      ]),
    }));
    expect(query.sort).toHaveBeenCalledWith({ paymentLastCheckedAt: 1, createdAt: 1 });
    expect(query.limit).toHaveBeenNthCalledWith(1, 50);
    expect(query.limit).toHaveBeenNthCalledWith(2, 9);
  });

  it('marks the exact reconciliation timestamp', async () => {
    const { repository, model } = setup();
    model.findByIdAndUpdate.mockReturnValue(fluent({ id: 'order-1' }));
    const checkedAt = new Date('2026-08-03T12:00:00.000Z');

    await repository.markChecked('order-1', checkedAt);

    expect(model.findByIdAndUpdate).toHaveBeenCalledWith(
      'order-1',
      { $set: { paymentLastCheckedAt: checkedAt } },
      { new: true },
    );
  });
});
