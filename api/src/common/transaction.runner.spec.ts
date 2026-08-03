import { Logger, ServiceUnavailableException } from '@nestjs/common';
import type { Connection } from 'mongoose';
import { TransactionRunner } from './transaction.runner';

function build(hello: unknown = { setName: 'rs0' }) {
  const command = jest.fn().mockResolvedValue(hello);
  const endSession = jest.fn().mockResolvedValue(undefined);
  const withTransaction = jest.fn().mockImplementation(async (fn) => fn());
  const session = { withTransaction, endSession };
  const connection = {
    db: { admin: jest.fn(() => ({ command })) },
    startSession: jest.fn().mockResolvedValue(session),
  } as unknown as Connection;
  return {
    runner: new TransactionRunner(connection), connection, command,
    session, withTransaction, endSession,
  };
}

describe('TransactionRunner', () => {
  const originalNodeEnv = process.env.NODE_ENV;

  beforeEach(() => {
    process.env.NODE_ENV = 'test';
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv;
    jest.restoreAllMocks();
  });

  it.each([
    [{ setName: 'rs0' }, true],
    [{ msg: 'isdbgrid' }, true],
    [{}, false],
  ])('detecta capacidade transacional em %p', async (hello, expected) => {
    const { runner } = build(hello);
    await expect(runner.isSupported()).resolves.toBe(expected);
  });

  it('memoriza a sondagem de capacidade', async () => {
    const { runner, command } = build();
    await runner.isSupported();
    await runner.isSupported();
    expect(command).toHaveBeenCalledTimes(1);
  });

  it('trata falha da sondagem como ambiente sem transação', async () => {
    const { runner, command } = build();
    command.mockRejectedValue(new Error('mongo offline'));
    await expect(runner.isSupported()).resolves.toBe(false);
    expect(Logger.prototype.warn).toHaveBeenCalledWith(
      expect.stringContaining('mongo offline'),
    );
  });

  it('executa fallback sem sessão fora de produção', async () => {
    const { runner, connection } = build({});
    const operation = jest.fn().mockResolvedValue('ok');

    await expect(runner.run(operation)).resolves.toBe('ok');
    expect(operation).toHaveBeenCalledWith(undefined);
    expect(connection.startSession).not.toHaveBeenCalled();
  });

  it('falha fechado em produção quando o Mongo não suporta transação', async () => {
    process.env.NODE_ENV = 'production';
    const { runner } = build({});
    const operation = jest.fn();

    await expect(runner.run(operation))
      .rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(operation).not.toHaveBeenCalled();
  });

  it('executa e retorna o callback dentro da sessão', async () => {
    const { runner, session, withTransaction, endSession } = build();
    const operation = jest.fn().mockResolvedValue({ committed: true });

    await expect(runner.run(operation)).resolves.toEqual({ committed: true });
    expect(operation).toHaveBeenCalledWith(session);
    expect(withTransaction).toHaveBeenCalledTimes(1);
    expect(endSession).toHaveBeenCalledTimes(1);
  });

  it('sempre encerra a sessão quando o callback falha', async () => {
    const { runner, endSession } = build();
    const operation = jest.fn().mockRejectedValue(new Error('write conflict'));

    await expect(runner.run(operation)).rejects.toThrow('write conflict');
    expect(endSession).toHaveBeenCalledTimes(1);
  });
});
