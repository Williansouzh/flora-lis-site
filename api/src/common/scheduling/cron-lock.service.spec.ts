import { Logger } from '@nestjs/common';
import type { Model } from 'mongoose';
import { CronLockService } from './cron-lock.service';
import type { CronLockDocument } from './schemas/cron-lock.schema';

function setup() {
  const findOneAndUpdate = jest.fn();
  const updateOne = jest.fn().mockResolvedValue({ acknowledged: true });
  const model = {
    collection: { findOneAndUpdate, updateOne },
  } as unknown as Model<CronLockDocument>;
  return {
    service: new CronLockService(model),
    findOneAndUpdate,
    updateOne,
  };
}

describe('CronLockService', () => {
  const now = new Date('2026-08-02T12:00:00.000Z');

  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(now);
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('runs only after atomically acquiring the named lease', async () => {
    const { service, findOneAndUpdate, updateOne } = setup();
    findOneAndUpdate.mockResolvedValue({ name: 'billing-dunning' });
    const task = jest.fn().mockResolvedValue(undefined);

    await expect(service.run('billing-dunning', 90_000, task)).resolves.toBe(true);

    expect(findOneAndUpdate).toHaveBeenCalledWith(
      { name: 'billing-dunning', leaseUntil: { $lte: now } },
      {
        $set: {
          owner: expect.stringMatching(/^\d+-[0-9a-f-]{36}$/),
          leaseUntil: new Date(now.getTime() + 90_000),
        },
      },
      { upsert: true },
    );
    expect(task).toHaveBeenCalledTimes(1);
    const acquiredOwner = findOneAndUpdate.mock.calls[0][1].$set.owner;
    expect(updateOne).toHaveBeenCalledWith(
      { name: 'billing-dunning', owner: acquiredOwner },
      { $set: { leaseUntil: new Date(0) } },
    );
    expect(findOneAndUpdate.mock.invocationCallOrder[0]).toBeLessThan(
      task.mock.invocationCallOrder[0],
    );
    expect(task.mock.invocationCallOrder[0]).toBeLessThan(
      updateOne.mock.invocationCallOrder[0],
    );
  });

  it('skips the tick when another replica wins the unique-key race', async () => {
    const { service, findOneAndUpdate, updateOne } = setup();
    findOneAndUpdate.mockRejectedValue({ code: 11_000 });
    const task = jest.fn();

    await expect(service.run('stock-alerts', 30_000, task)).resolves.toBe(false);

    expect(task).not.toHaveBeenCalled();
    expect(updateOne).not.toHaveBeenCalled();
    expect(Logger.prototype.error).not.toHaveBeenCalled();
  });

  it.each([
    ['an ordinary Error', new Error('mongo unavailable')],
    ['a non-duplicate driver error', { code: 91 }],
    ['a null throwable', null],
  ])('skips and logs acquisition failure for %s', async (_label, failure) => {
    const { service, findOneAndUpdate, updateOne } = setup();
    findOneAndUpdate.mockRejectedValue(failure);
    const task = jest.fn();

    await expect(service.run('job', 1_000, task)).resolves.toBe(false);

    expect(task).not.toHaveBeenCalled();
    expect(updateOne).not.toHaveBeenCalled();
    expect(Logger.prototype.error).toHaveBeenCalledWith(
      'Lock "job": falha ao adquirir; tick ignorado.',
      failure,
    );
  });

  it('releases the lease even when the task fails', async () => {
    const { service, findOneAndUpdate, updateOne } = setup();
    findOneAndUpdate.mockResolvedValue({ name: 'job' });
    const failure = new Error('task failed');

    await expect(
      service.run('job', 1_000, async () => {
        throw failure;
      }),
    ).rejects.toBe(failure);

    expect(updateOne).toHaveBeenCalledTimes(1);
  });

  it('does not hide successful execution when release fails', async () => {
    const { service, findOneAndUpdate, updateOne } = setup();
    findOneAndUpdate.mockResolvedValue({ name: 'job' });
    updateOne.mockRejectedValue(new Error('primary stepped down'));

    await expect(service.run('job', 1_000, async () => undefined)).resolves.toBe(
      true,
    );
    expect(Logger.prototype.warn).toHaveBeenCalledWith(
      'Lock "job": falha ao liberar (expira via TTL): primary stepped down',
    );
  });

  it('logs an opaque release failure without serializing its content', async () => {
    const { service, findOneAndUpdate, updateOne } = setup();
    findOneAndUpdate.mockResolvedValue({ name: 'job' });
    updateOne.mockRejectedValue({ password: 'secret' });

    await expect(service.run('job', 1_000, async () => undefined)).resolves.toBe(
      true,
    );
    expect(Logger.prototype.warn).toHaveBeenCalledWith(
      'Lock "job": falha ao liberar (expira via TTL): erro desconhecido',
    );
  });
});
