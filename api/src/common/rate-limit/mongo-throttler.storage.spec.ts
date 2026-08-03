import type { Model } from 'mongoose';
import { MongoThrottlerStorage } from './mongo-throttler.storage';
import type { ThrottleBucketDocument } from './schemas/throttle-bucket.schema';

function setup() {
  const findOneAndUpdate = jest.fn();
  const model = {
    collection: { findOneAndUpdate },
  } as unknown as Model<ThrottleBucketDocument>;
  return {
    storage: new MongoThrottlerStorage(model),
    findOneAndUpdate,
  };
}

describe('MongoThrottlerStorage', () => {
  const now = new Date('2026-08-02T12:00:00.000Z');

  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(now);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('atomically increments a fixed window and returns remaining time', async () => {
    const { storage, findOneAndUpdate } = setup();
    findOneAndUpdate.mockResolvedValue({
      key: 'tenant:client',
      totalHits: 2,
      expiresAt: new Date(now.getTime() + 5_001),
      blockedUntil: null,
      cleanupAt: new Date(now.getTime() + 65_000),
    });

    await expect(
      storage.increment('tenant:client', 5_000, 3, 20_000, 'default'),
    ).resolves.toEqual({
      totalHits: 2,
      timeToExpire: 6,
      isBlocked: false,
      timeToBlockExpire: 0,
    });

    const [filter, pipeline, options] = findOneAndUpdate.mock.calls[0];
    expect(filter).toEqual({ key: 'tenant:client' });
    expect(options).toEqual({ upsert: true, returnDocument: 'after' });
    expect(pipeline).toHaveLength(5);
    expect(pipeline[2].$set).toMatchObject({ key: 'tenant:client' });
    expect(pipeline[3].$set.cleanupAt).toEqual(
      new Date(now.getTime() + 80_000),
    );
    expect(pipeline[4]).toEqual({
      $unset: ['_windowActive', '_blockActive', '_hitsBeforeRequest'],
    });
  });

  it('reports an active block without negative durations', async () => {
    const { storage, findOneAndUpdate } = setup();
    findOneAndUpdate.mockResolvedValue({
      key: 'key',
      totalHits: 4,
      expiresAt: new Date(now.getTime() - 1),
      blockedUntil: new Date(now.getTime() + 10_001),
      cleanupAt: new Date(now.getTime() + 70_000),
    });

    await expect(storage.increment('key', 5_000, 3, 10_000, 'auth')).resolves.toEqual({
      totalHits: 4,
      timeToExpire: 0,
      isBlocked: true,
      timeToBlockExpire: 11,
    });
  });

  it('treats an expired block as inactive', async () => {
    const { storage, findOneAndUpdate } = setup();
    findOneAndUpdate.mockResolvedValue({
      key: 'key',
      totalHits: 1,
      expiresAt: new Date(now.getTime() + 1_000),
      blockedUntil: new Date(now.getTime() - 1),
      cleanupAt: new Date(now.getTime() + 61_000),
    });

    await expect(storage.increment('key', 1_000, 3, 500, 'auth')).resolves.toMatchObject({
      isBlocked: false,
      timeToBlockExpire: 0,
    });
  });

  it('retries a duplicate first upsert against the winning document', async () => {
    const { storage, findOneAndUpdate } = setup();
    findOneAndUpdate
      .mockRejectedValueOnce({ code: 11_000 })
      .mockResolvedValueOnce({
        key: 'key',
        totalHits: 2,
        expiresAt: new Date(now.getTime() + 1_000),
        cleanupAt: new Date(now.getTime() + 61_000),
      });

    await expect(storage.increment('key', 1_000, 3, 500, 'auth')).resolves.toMatchObject({
      totalHits: 2,
      isBlocked: false,
    });
    expect(findOneAndUpdate).toHaveBeenCalledTimes(2);
    expect(findOneAndUpdate.mock.calls[1][2]).toEqual({
      upsert: false,
      returnDocument: 'after',
    });
    expect(findOneAndUpdate.mock.calls[1][1]).toBe(
      findOneAndUpdate.mock.calls[0][1],
    );
  });

  it.each([
    ['an Error', new Error('mongo unavailable')],
    ['a non-duplicate driver error', { code: 12_345 }],
    ['a null throwable', null],
  ])('propagates %s without retry', async (_label, failure) => {
    const { storage, findOneAndUpdate } = setup();
    findOneAndUpdate.mockRejectedValue(failure);

    await expect(storage.increment('key', 1_000, 3, 500, 'auth')).rejects.toBe(
      failure,
    );
    expect(findOneAndUpdate).toHaveBeenCalledTimes(1);
  });

  it('fails closed when Mongo does not return the persisted bucket', async () => {
    const { storage, findOneAndUpdate } = setup();
    findOneAndUpdate.mockResolvedValue(null);

    await expect(
      storage.increment('key', 1_000, 3, 500, 'auth'),
    ).rejects.toThrow('Não foi possível persistir o contador de rate limit.');
  });
});
