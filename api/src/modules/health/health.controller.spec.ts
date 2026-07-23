import type { Response } from 'express';
import type { Connection } from 'mongoose';
import { HealthController } from './health.controller';

describe('HealthController', () => {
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
});
