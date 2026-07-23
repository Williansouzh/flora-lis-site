import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { AuthenticatedUser, JwtPayload } from 'src/common/roles';
import { currentTenantId } from 'src/common/tenant-context';

/**
 * Valida o Bearer token e devolve o usuário anexado a `req.user`.
 * Usa o MESMO segredo (`AUTH_SECRET`) e algoritmo (HS256) do frontend, de modo
 * que o middleware do Next valide os tokens emitidos aqui sem configuração extra.
 *
 * Multi-tenant: um token emitido para a loja A não vale na loja B — o
 * `tenantId` do payload precisa bater com o tenant resolvido pelo host da
 * request. `superadmin` (plataforma) é a exceção.
 */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(config: ConfigService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.get<string>('authSecret') as string,
      algorithms: ['HS256'],
    });
  }

  validate(payload: JwtPayload): AuthenticatedUser {
    const requestTenantId = currentTenantId();
    // Token sem tenantId (legado, pré-SaaS) também é rejeitado: aceitar
    // significaria uma sessão válida em QUALQUER loja.
    if (payload.role !== 'superadmin') {
      if (!requestTenantId) {
        throw new UnauthorizedException(
          'Não foi possível resolver a loja desta sessão.',
        );
      }
      if (!payload.tenantId || payload.tenantId !== requestTenantId) {
        throw new UnauthorizedException('Sessão não pertence a esta loja.');
      }
    }

    return {
      sub: payload.sub,
      email: payload.email,
      name: payload.name,
      role: payload.role,
      tenantId: payload.tenantId,
    };
  }
}
