import { UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { ExecutionContext } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import { ServiceTokenGuard } from './service-token.guard';

const TOKEN = 'service-token-com-32-caracteres-ok';
const PREVIOUS = 'token-anterior-com-32-caracteres-x';

function context(authorization?: string): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ headers: authorization ? { authorization } : {} }),
    }),
    getHandler: () => undefined,
    getClass: () => undefined,
  } as unknown as ExecutionContext;
}

function build(options: { serviceOnly?: boolean; tokens?: (string | undefined)[] } = {}) {
  const reflector = {
    getAllAndOverride: jest.fn().mockReturnValue(options.serviceOnly ?? true),
  } as unknown as Reflector;
  const [current, previous] = options.tokens ?? [TOKEN, PREVIOUS];
  const config = {
    get: jest.fn().mockImplementation((key: string) =>
      key === 'channelServiceToken' ? current : previous,
    ),
  } as unknown as ConfigService;
  return new ServiceTokenGuard(reflector, config);
}

describe('ServiceTokenGuard', () => {
  it('deixa passar rota que não é de serviço', () => {
    const guard = build({ serviceOnly: false });

    expect(guard.canActivate(context())).toBe(true);
  });

  it('aceita a credencial vigente e a anterior durante a rotação', () => {
    const guard = build();

    expect(guard.canActivate(context(`Bearer ${TOKEN}`))).toBe(true);
    expect(guard.canActivate(context(`bearer ${PREVIOUS}`))).toBe(true);
  });

  it.each([
    ['sem cabeçalho', undefined],
    ['token errado', 'Bearer token-errado-com-32-caracteres'],
    ['sem esquema Bearer', TOKEN],
    ['prefixo do token válido', `Bearer ${TOKEN.slice(0, 20)}`],
  ])('recusa %s', (_caso, authorization) => {
    const guard = build();

    expect(() => guard.canActivate(context(authorization))).toThrow(
      UnauthorizedException,
    );
  });

  it('sem credencial configurada a rota fica fechada', () => {
    const guard = build({ tokens: [undefined, undefined] });

    expect(() => guard.canActivate(context(`Bearer ${TOKEN}`))).toThrow(
      UnauthorizedException,
    );
  });
});
