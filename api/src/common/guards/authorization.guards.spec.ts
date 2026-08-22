import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { runWithTenant } from '../tenant-context';
import { JwtAuthGuard } from './jwt-auth.guard';
import { OptionalJwtAuthGuard } from './optional-jwt-auth.guard';
import { PlanFeatureGuard } from './plan-feature.guard';
import { RolesGuard } from './roles.guard';
import { tenantStoreFixture } from 'src/common/tenant-context.fixture';

const mockPassportCanActivate = jest.fn();

jest.mock('@nestjs/passport', () => ({
  AuthGuard: () =>
    class {
      canActivate(context: ExecutionContext) {
        return mockPassportCanActivate(context);
      }
    },
}));

function executionContext(user?: { role?: string }): ExecutionContext {
  const handler = jest.fn();
  class Controller {}

  return {
    getHandler: () => handler,
    getClass: () => Controller,
    switchToHttp: () => ({
      getRequest: () => ({ user }),
    }),
  } as unknown as ExecutionContext;
}

describe('authorization guards', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('RolesGuard', () => {
    it('allows routes without role metadata', () => {
      const reflector = {
        getAllAndOverride: jest.fn().mockReturnValue(undefined),
      } as unknown as Reflector;

      expect(new RolesGuard(reflector).canActivate(executionContext())).toBe(true);
    });

    it('allows an empty role policy', () => {
      const reflector = {
        getAllAndOverride: jest.fn().mockReturnValue([]),
      } as unknown as Reflector;

      expect(new RolesGuard(reflector).canActivate(executionContext())).toBe(true);
    });

    it('allows superadmin and an explicitly authorized role', () => {
      const reflector = {
        getAllAndOverride: jest.fn().mockReturnValue(['admin']),
      } as unknown as Reflector;
      const guard = new RolesGuard(reflector);

      expect(guard.canActivate(executionContext({ role: 'superadmin' }))).toBe(true);
      expect(guard.canActivate(executionContext({ role: 'admin' }))).toBe(true);
    });

    it.each([
      ['missing identity', undefined],
      ['incompatible role', { role: 'operator' }],
    ])('rejects %s', (_label, user) => {
      const reflector = {
        getAllAndOverride: jest.fn().mockReturnValue(['admin']),
      } as unknown as Reflector;

      expect(() =>
        new RolesGuard(reflector).canActivate(executionContext(user)),
      ).toThrow(new ForbiddenException('Acesso negado para o seu perfil.'));
    });
  });

  describe('PlanFeatureGuard', () => {
    it('allows routes without a plan feature', () => {
      const reflector = {
        getAllAndOverride: jest.fn().mockReturnValue(undefined),
      } as unknown as Reflector;

      expect(new PlanFeatureGuard(reflector).canActivate(executionContext())).toBe(
        true,
      );
    });

    it('allows superadmin independently of the tenant plan', () => {
      const reflector = {
        getAllAndOverride: jest.fn().mockReturnValue('allowFiscal'),
      } as unknown as Reflector;

      expect(
        new PlanFeatureGuard(reflector).canActivate(
          executionContext({ role: 'superadmin' }),
        ),
      ).toBe(true);
    });

    it('allows a feature included in the current tenant plan', () => {
      const reflector = {
        getAllAndOverride: jest.fn().mockReturnValue('allowFiscal'),
      } as unknown as Reflector;

      const result = runWithTenant(
        tenantStoreFixture(tenantStoreFixture({ tenantId: 'tenant-1', slug: 'store', name: 'Store', plan: 'complete' })),
        () =>
          new PlanFeatureGuard(reflector).canActivate(
            executionContext({ role: 'admin' }),
          ),
      );

      expect(result).toBe(true);
    });

    it.each([
      ['a tenant without context (free fallback)', undefined],
      ['a plan without the feature', 'essential'],
      ['an unknown plan', 'legacy'],
    ])('rejects %s', (_label, plan) => {
      const reflector = {
        getAllAndOverride: jest.fn().mockReturnValue('allowFiscal'),
      } as unknown as Reflector;
      const activate = () =>
        new PlanFeatureGuard(reflector).canActivate(
          executionContext({ role: 'admin' }),
        );

      const call = plan
        ? () =>
            runWithTenant(
              tenantStoreFixture({ tenantId: 'tenant-1', slug: 'store', name: 'Store', plan }),
              activate,
            )
        : activate;

      expect(call).toThrow(
        new ForbiddenException({
          code: 'PLAN_UPGRADE_REQUIRED',
          message: 'Este recurso não está incluído no seu plano atual.',
          feature: 'allowFiscal',
        }),
      );
    });
  });

  describe('JWT guards', () => {
    it('bypasses Passport only for public routes', () => {
      const publicReflector = {
        getAllAndOverride: jest.fn().mockReturnValue(true),
      } as unknown as Reflector;
      const context = executionContext();

      expect(new JwtAuthGuard(publicReflector).canActivate(context)).toBe(true);
      expect(mockPassportCanActivate).not.toHaveBeenCalled();
    });

    it('delegates protected routes to Passport', () => {
      const reflector = {
        getAllAndOverride: jest.fn().mockReturnValue(false),
      } as unknown as Reflector;
      const context = executionContext();
      mockPassportCanActivate.mockReturnValue('passport-result');

      expect(new JwtAuthGuard(reflector).canActivate(context)).toBe(
        'passport-result',
      );
      expect(mockPassportCanActivate).toHaveBeenCalledWith(context);
    });

    it('delegates optional authentication and tolerates an absent user', () => {
      const context = executionContext();
      mockPassportCanActivate.mockReturnValue(true);
      const guard = new OptionalJwtAuthGuard();

      expect(guard.canActivate(context)).toBe(true);
      expect(guard.handleRequest(undefined, { id: 'user-1' })).toEqual({
        id: 'user-1',
      });
      expect(guard.handleRequest(undefined, undefined)).toBeUndefined();
    });
  });
});
