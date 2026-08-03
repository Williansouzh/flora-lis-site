import { OrderRefundRepository } from './order-refund.repository';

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
    updateOne: jest.fn(),
    find: jest.fn(),
  };
  return { repository: new OrderRefundRepository(model as never), model };
}

describe('OrderRefundRepository', () => {
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-08-03T12:00:00.000Z'));
  });

  afterEach(() => jest.useRealTimers());

  it('claims an eligible full refund with an expiring lease', async () => {
    const { repository, model } = setup();
    model.findOneAndUpdate.mockReturnValue(fluent({ id: 'order-1' }));
    const leaseUntil = new Date('2026-08-03T12:01:00.000Z');

    await repository.claim('order-1', leaseUntil);

    const [filter, update, options] = model.findOneAndUpdate.mock.calls[0];
    expect(filter).toMatchObject({
      _id: 'order-1',
      paymentStatus: 'approved',
      gatewayPaymentId: { $type: 'string', $ne: '' },
      status: { $in: ['pendente', 'confirmado', 'em_preparo', 'em_entrega', 'cancelado'] },
    });
    expect(filter.$or).toContainEqual({
      refundStatus: 'processing',
      refundLeaseUntil: { $lte: new Date('2026-08-03T12:00:00.000Z') },
    });
    expect(update).toEqual({
      $set: {
        refundStatus: 'processing',
        refundRequestedAt: new Date('2026-08-03T12:00:00.000Z'),
        refundLeaseUntil: leaseUntil,
        refundNextAttemptAt: null,
        refundLastError: '',
      },
      $inc: { refundAttempts: 1 },
    });
    expect(options).toEqual({ new: true });
  });

  it('completes a claimed refund and clears reconciliation state', async () => {
    const { repository, model } = setup();
    model.findOneAndUpdate.mockReturnValue(fluent({ id: 'order-1' }));

    await repository.complete('order-1', 'refund-1');

    expect(model.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: 'order-1', refundStatus: 'processing' },
      { $set: {
        refundStatus: 'refunded',
        gatewayRefundId: 'refund-1',
        refundCompletedAt: new Date('2026-08-03T12:00:00.000Z'),
        refundLeaseUntil: null,
        refundNextAttemptAt: null,
        refundLastError: '',
        paymentReconciliationIssue: null,
      } },
      { new: true },
    );
  });

  it('fails a claimed refund and schedules its retry', async () => {
    const { repository, model } = setup();
    model.findOneAndUpdate.mockReturnValue(fluent(null));
    const retryAt = new Date('2026-08-03T12:05:00.000Z');

    await repository.fail('order-1', 'gateway down', retryAt);

    expect(model.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: 'order-1', refundStatus: 'processing' },
      { $set: {
        refundStatus: 'failed',
        refundLeaseUntil: null,
        refundNextAttemptAt: retryAt,
        refundLastError: 'gateway down',
        paymentReconciliationIssue: 'refund_failed',
      } },
      { new: true },
    );
  });

  it('atomically reserves a partial amount under the order total', async () => {
    const { repository, model } = setup();
    model.findOneAndUpdate.mockReturnValue(fluent({ id: 'order-1' }));

    await repository.reserveAmount('order-1', 2500);

    expect(model.findOneAndUpdate).toHaveBeenCalledWith(
      {
        _id: 'order-1',
        $expr: { $lte: [{ $add: ['$refundedAmount', 2500] }, '$total'] },
      },
      { $inc: { refundedAmount: 2500 } },
      { new: true },
    );
  });

  it('releases a partial reservation as compensation', async () => {
    const { repository, model } = setup();
    model.updateOne.mockReturnValue(fluent());

    await repository.releaseAmount('order-1', 2500);

    expect(model.updateOne).toHaveBeenCalledWith(
      { _id: 'order-1' },
      { $inc: { refundedAmount: -2500 } },
    );
  });

  it('appends resolutions without replacing their history', async () => {
    const { repository, model } = setup();
    model.findByIdAndUpdate.mockReturnValue(fluent({ id: 'order-1' }));
    const resolution = { type: 'refund', amount: 2500 };

    await repository.pushResolution('order-1', resolution);

    expect(model.findByIdAndUpdate).toHaveBeenCalledWith(
      'order-1',
      { $push: { resolutions: resolution } },
      { new: true },
    );
  });

  it('selects every recoverable refund state with safe default and explicit limits', async () => {
    const { repository, model } = setup();
    const query = fluent([]);
    model.find.mockReturnValue(query);

    await repository.findDueForRecovery();
    await repository.findDueForRecovery(8);

    expect(model.find).toHaveBeenCalledWith({
      paymentStatus: 'approved',
      gatewayPaymentId: { $type: 'string', $ne: '' },
      $or: [
        { refundStatus: 'processing', refundLeaseUntil: { $lte: new Date('2026-08-03T12:00:00.000Z') } },
        { refundStatus: 'failed', refundNextAttemptAt: { $lte: new Date('2026-08-03T12:00:00.000Z') } },
        { refundStatus: 'refunded', status: { $in: ['pendente', 'confirmado', 'em_preparo', 'em_entrega'] } },
        {
          status: 'cancelado',
          paymentReconciliationIssue: 'approved_after_order_cancelled',
          $or: [{ refundStatus: 'not_required' }, { refundStatus: { $exists: false } }],
        },
      ],
    });
    expect(query.sort).toHaveBeenCalledWith({ refundNextAttemptAt: 1, refundRequestedAt: 1 });
    expect(query.limit).toHaveBeenNthCalledWith(1, 25);
    expect(query.limit).toHaveBeenNthCalledWith(2, 8);
  });

  it('marks refunds unavailable and increments the attempt counter', async () => {
    const { repository, model } = setup();
    model.findByIdAndUpdate.mockReturnValue(fluent(null));

    await repository.markUnavailable('order-1', 'missing gateway id');

    expect(model.findByIdAndUpdate).toHaveBeenCalledWith(
      'order-1',
      {
        $set: {
          refundStatus: 'failed',
          refundLastError: 'missing gateway id',
          paymentReconciliationIssue: 'refund_failed',
        },
        $inc: { refundAttempts: 1 },
      },
      { new: true },
    );
  });
});
