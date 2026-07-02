import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../decorators/roles.decorator';
import type { AuthenticatedUser, Role } from '../roles';

/**
 * Autoriza por papel. Rotas sem @Roles() passam (a autenticação em si é
 * responsabilidade do JwtAuthGuard). Rotas com @Roles() exigem que o usuário
 * autenticado possua um dos papéis listados.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required || required.length === 0) return true;

    const { user } = context
      .switchToHttp()
      .getRequest<{ user?: AuthenticatedUser }>();

    // Superadmin (plataforma) tem acesso a qualquer rota autenticada.
    if (user?.role === 'superadmin') return true;

    if (!user || !required.includes(user.role)) {
      throw new ForbiddenException('Acesso negado para o seu perfil.');
    }
    return true;
  }
}
