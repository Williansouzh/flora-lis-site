import type { Response } from 'express';
import type { Connection } from 'mongoose';
import { HealthController } from './health.controller';

describe('HealthController', () => {
  const originalGitSha = process.env.GIT_SHA;

  afterEach(() => {
    if (originalGitSha === undefined) delete process.env.GIT_SHA;
    else process.env.GIT_SHA = originalGitSha;
  });

  const response = () =>
    ({
      status: jest.fn().mockReturnThis(),
    }) as unknown as Response;

  it('mantém o liveness disponível quando o banco está desconectado', () => {
    const controller = new HealthController({
      readyState: 0,
    } as Connection);

    expect(controller.live()).toEqual(
      expect.objectContaining({ status: 'ok', db: 'down' }),
    );
  });

  it('responde 503 no readiness quando o banco está desconectado', async () => {
    const controller = new HealthController({
      readyState: 0,
    } as Connection);
    const res = response();

    await expect(controller.ready(res)).resolves.toEqual(
      expect.objectContaining({ status: 'not_ready', db: 'down' }),
    );
    expect(res.status).toHaveBeenCalledWith(503);
  });

  it('só declara readiness após um ping bem-sucedido', async () => {
    const command = jest.fn().mockResolvedValue({ ok: 1 });
    const controller = new HealthController({
      readyState: 1,
      db: { command },
    } as unknown as Connection);
    const res = response();

    await expect(controller.ready(res)).resolves.toEqual(
      expect.objectContaining({ status: 'ok', db: 'up' }),
    );
    expect(command).toHaveBeenCalledWith({ ping: 1 }, { timeoutMS: 1_000 });
    expect(res.status).not.toHaveBeenCalled();
  });

  it('responde 503 quando o ping falha mesmo com socket conectado', async () => {
    const command = jest.fn().mockRejectedValue(new Error('mongo timeout'));
    const controller = new HealthController({
      readyState: 1,
      db: { command },
    } as unknown as Connection);
    const res = response();

    await expect(controller.ready(res)).resolves.toEqual(
      expect.objectContaining({ status: 'not_ready', db: 'down' }),
    );
    expect(res.status).toHaveBeenCalledWith(503);
  });

  it('não tenta ping quando a conexão não expõe db', async () => {
    const controller = new HealthController({ readyState: 1 } as Connection);
    const res = response();
    await expect(controller.ready(res)).resolves.toEqual(
      expect.objectContaining({ status: 'not_ready' }),
    );
  });

  it('mantém o endpoint legado como alias exato do readiness', async () => {
    const command = jest.fn().mockResolvedValue({ ok: 1 });
    const controller = new HealthController({
      readyState: 1, db: { command },
    } as unknown as Connection);
    const res = response();

    const result = await controller.check(res);
    expect(result).toEqual(expect.objectContaining({
      status: 'ok', db: 'up', checks: { process: 'up', database: 'up' },
    }));
  });

  it('publica SHA imutável, uptime e timestamp parseável', () => {
    process.env.GIT_SHA = 'abc123';
    const controller = new HealthController({ readyState: 1 } as Connection);
    const result = controller.live();

    expect(result.version).toBe('abc123');
    expect(result.uptime).toEqual(expect.any(Number));
    expect(Number.isNaN(Date.parse(result.timestamp))).toBe(false);
  });
});
