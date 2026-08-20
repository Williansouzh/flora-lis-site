import { ForbiddenException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import { CapabilityGuard } from './capability.guard';
import type { AccessService } from 'src/modules/access/access.service';
import type { Capability } from '../access/capabilities';
import type { AuthenticatedUser } from '../roles';

function context(user?: Partial<AuthenticatedUser>): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
    getHandler: () => undefined,
    getClass: () => undefined,
  } as unknown as ExecutionContext;
}

function build(options: {
  required?: Capability | undefined;
  capabilities?: Capability[];
}) {
  const reflector = {
    getAllAndOverride: jest.fn().mockReturnValue(options.required),
  } as unknown as Reflector;
  const access = {
    capabilitiesOf: jest
      .fn()
      .mockResolvedValue(new Set(options.capabilities ?? [])),
  } as unknown as AccessService;
  return { guard: new CapabilityGuard(reflector, access), access };
}

describe('CapabilityGuard', () => {
  it('rota sem capability declarada continua valendo pelo papel', async () => {
    const { guard, access } = build({ required: undefined });

    await expect(
      guard.canActivate(context({ role: 'gerente', sub: 'user-1' })),
    ).resolves.toBe(true);
    expect(access.capabilitiesOf).not.toHaveBeenCalled();
  });

  it('autoriza quem tem a capability', async () => {
    const { guard } = build({
      required: 'orders.refund',
      capabilities: ['orders.refund'],
    });

    await expect(
      guard.canActivate(context({ role: 'gerente', sub: 'user-1' })),
    ).resolves.toBe(true);
  });

  it('nega quem não tem, mesmo sendo admin da loja', async () => {
    const { guard } = build({
      required: 'orders.refund',
      capabilities: ['orders.manage'],
    });

    await expect(
      guard.canActivate(context({ role: 'gerente', sub: 'user-1' })),
    ).rejects.toThrow(ForbiddenException);
  });

  it('superadmin passa sem consultar concessão', async () => {
    const { guard, access } = build({ required: 'orders.refund' });

    await expect(
      guard.canActivate(context({ role: 'superadmin', sub: 'plataforma' })),
    ).resolves.toBe(true);
    expect(access.capabilitiesOf).not.toHaveBeenCalled();
  });

  it('request sem usuário é negada', async () => {
    const { guard } = build({ required: 'orders.refund' });

    await expect(guard.canActivate(context(undefined))).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('consulta as concessões a cada request: revogar vale na hora', async () => {
    const { guard, access } = build({
      required: 'orders.refund',
      capabilities: ['orders.refund'],
    });
    const request = context({ role: 'gerente', sub: 'user-1' });

    await guard.canActivate(request);
    await guard.canActivate(request);

    expect(access.capabilitiesOf).toHaveBeenCalledTimes(2);
  });
});
