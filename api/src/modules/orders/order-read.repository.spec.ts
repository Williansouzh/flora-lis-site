import { Types } from 'mongoose';
import { SAFETY_LIST_LIMIT } from 'src/common/collection-limits';
import { SKIP_TENANT_SCOPE } from 'src/common/tenant-scope.plugin';
import { OrderReadRepository } from './order-read.repository';

function fluent(result: unknown = []) {
  const query: Record<string, jest.Mock> = {};
  for (const method of ['sort', 'limit', 'skip', 'lean', 'select', 'setOptions', 'session']) {
    query[method] = jest.fn().mockReturnValue(query);
  }
  query.exec = jest.fn().mockResolvedValue(result);
  query.cursor = jest.fn().mockReturnValue({ stream: true });
  return query;
}

function setup() {
  const model = {
    find: jest.fn(),
    findById: jest.fn(),
    findOne: jest.fn(),
    countDocuments: jest.fn(),
  };
  return { repository: new OrderReadRepository(model as never), model };
}

describe('OrderReadRepository', () => {
  it('finds bounded abandoned orders in chronological order', async () => {
    const { repository, model } = setup();
    const query = fluent([{ id: 'order-1' }]);
    model.find.mockReturnValue(query);
    const cutoff = new Date('2026-08-01T10:00:00.000Z');

    await expect(repository.findAbandonedUnpaid(cutoff)).resolves.toEqual([{ id: 'order-1' }]);
    expect(model.find).toHaveBeenCalledWith({
      paymentStatus: 'pending',
      recoveryEmailSentAt: null,
      customerEmail: { $nin: [null, ''] },
      createdAt: { $lte: cutoff },
    });
    expect(query.sort).toHaveBeenCalledWith({ createdAt: 1 });
    expect(query.limit).toHaveBeenCalledWith(SAFETY_LIST_LIMIT);
  });

  it('lists recent orders with a safety bound', async () => {
    const { repository, model } = setup();
    const query = fluent([]);
    model.find.mockReturnValue(query);

    await repository.findAll();

    expect(model.find).toHaveBeenCalledWith();
    expect(query.sort).toHaveBeenCalledWith({ createdAt: -1 });
    expect(query.limit).toHaveBeenCalledWith(SAFETY_LIST_LIMIT);
  });

  it('pins export tenant scope and exposes only CSV fields', () => {
    const { repository, model } = setup();
    const query = fluent();
    model.find.mockReturnValue(query);
    const tenantId = new Types.ObjectId();

    expect(repository.streamForExport(tenantId.toString())).toEqual({ stream: true });
    expect(model.find).toHaveBeenCalledWith({ tenantId });
    expect(query.setOptions).toHaveBeenCalledWith({ [SKIP_TENANT_SCOPE]: true });
    expect(query.select).toHaveBeenCalledWith(
      'createdAt customerName customerEmail customerPhone deliveryMethod paymentMethod status subtotal discount deliveryFee giftCardFee total items.name items.quantity',
    );
    expect(query.sort).toHaveBeenCalledWith({ createdAt: -1, _id: -1 });
  });

  it('applies all admin filters and escapes regex input', async () => {
    const { repository, model } = setup();
    const id = new Types.ObjectId();
    const query = fluent([{ _id: id, customerName: 'Ana', tenantId: 'internal' }]);
    model.find.mockReturnValue(query);
    model.countDocuments.mockResolvedValue(41);

    await expect(repository.findAllPaginated({
      page: 2,
      limit: 10,
      status: 'confirmado',
      search: ' Ana.* ',
      minTotal: 100,
      maxTotal: 500,
    })).resolves.toEqual({
      items: [{ id: id.toString(), customerName: 'Ana' }],
      total: 41,
    });
    const filter = model.find.mock.calls[0][0];
    expect(filter.status).toBe('confirmado');
    expect(filter.total).toEqual({ $gte: 100, $lte: 500 });
    expect(filter.$or[0].customerName).toEqual(/Ana\.\*/i);
    expect(query.skip).toHaveBeenCalledWith(10);
    expect(query.limit).toHaveBeenCalledWith(10);
    expect(model.countDocuments).toHaveBeenCalledWith(filter);
  });

  it('uses pagination defaults and ignores blank optional filters', async () => {
    const { repository, model } = setup();
    const query = fluent([]);
    model.find.mockReturnValue(query);
    model.countDocuments.mockResolvedValue(0);

    await repository.findAllPaginated({ search: '   ' });

    expect(model.find).toHaveBeenCalledWith({});
    expect(query.skip).toHaveBeenCalledWith(0);
    expect(query.limit).toHaveBeenCalledWith(20);
  });

  it.each([
    [{ minTotal: 0 }, { $gte: 0 }],
    [{ maxTotal: 0 }, { $lte: 0 }],
  ])('supports one-sided total filter %p', async (input, expected) => {
    const { repository, model } = setup();
    model.find.mockReturnValue(fluent([]));
    model.countDocuments.mockResolvedValue(0);

    await repository.findAllPaginated(input);

    expect(model.find).toHaveBeenCalledWith({ total: expected });
  });

  it('finds by id with and without a transaction session', async () => {
    const { repository, model } = setup();
    const query = fluent({ id: 'order-1' });
    model.findById.mockReturnValue(query);
    const session = { id: 'session' } as never;

    await repository.findById('order-1', session);
    await repository.findById('order-2');

    expect(query.session).toHaveBeenNthCalledWith(1, session);
    expect(query.session).toHaveBeenNthCalledWith(2, null);
  });

  it('finds bounded orders for a customer', async () => {
    const { repository, model } = setup();
    const query = fluent([]);
    model.find.mockReturnValue(query);
    const customerId = new Types.ObjectId();

    await repository.findByCustomer(customerId.toString());

    expect(model.find).toHaveBeenCalledWith({ customerId });
    expect(query.sort).toHaveBeenCalledWith({ createdAt: -1 });
    expect(query.limit).toHaveBeenCalledWith(SAFETY_LIST_LIMIT);
  });

  it('paginates and serializes customer orders with defaults and explicit values', async () => {
    const { repository, model } = setup();
    const id = new Types.ObjectId();
    const query = fluent([{ _id: id, total: 100 }]);
    model.find.mockReturnValue(query);
    model.countDocuments.mockResolvedValue(1);
    const customerId = new Types.ObjectId();

    await expect(repository.findByCustomerPaginated(customerId.toString())).resolves.toEqual({
      items: [{ id: id.toString(), total: 100 }], total: 1,
    });
    await repository.findByCustomerPaginated(customerId.toString(), 3, 5);
    expect(query.skip).toHaveBeenNthCalledWith(1, 0);
    expect(query.limit).toHaveBeenNthCalledWith(1, 20);
    expect(query.skip).toHaveBeenNthCalledWith(2, 10);
    expect(query.limit).toHaveBeenNthCalledWith(2, 5);
  });

  it.each([
    ['findByGatewayPaymentId', 'gateway-1', { gatewayPaymentId: 'gateway-1' }],
    ['findByIdempotencyKey', 'checkout-1', { idempotencyKey: 'checkout-1' }],
  ] as const)('delegates %s to an exact lookup', async (method, value, expected) => {
    const { repository, model } = setup();
    model.findOne.mockReturnValue(fluent({ id: 'order-1' }));

    await repository[method](value);

    expect(model.findOne).toHaveBeenCalledWith(expected);
  });

  it('looks up public access token with optional session', async () => {
    const { repository, model } = setup();
    const query = fluent({ id: 'order-1' });
    model.findOne.mockReturnValue(query);
    const session = { id: 'session' } as never;

    await repository.findByAccessToken('token', session);
    await repository.findByAccessToken('token');

    expect(model.findOne).toHaveBeenCalledWith({ accessToken: 'token' });
    expect(query.session).toHaveBeenNthCalledWith(1, session);
    expect(query.session).toHaveBeenNthCalledWith(2, null);
  });
});
