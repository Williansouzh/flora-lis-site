import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AccessService } from 'src/modules/access/access.service';
import { CAPABILITY_KEY } from '../decorators/require-capability.decorator';
import type { Capability } from '../access/capabilities';
import type { AuthenticatedUser } from '../roles';

/**
 * Autoriza por capability. Rotas sem `@RequireCapability` passam — o papel
 * continua sendo a autorização delas.
 *
 * A leitura das concessões é feita **a cada request**, de propósito: cache de
 * permissão significa que revogar acesso só vale daqui a pouco, e "daqui a
 * pouco" é justamente o intervalo em que alguém revoga com pressa.
 */
@Injectable()
export class CapabilityGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly access: AccessService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<Capability>(
      CAPABILITY_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!required) return true;

    const { user } = context
      .switchToHttp()
      .getRequest<{ user?: AuthenticatedUser }>();
    if (!user) throw new ForbiddenException('Acesso negado para o seu perfil.');
    if (user.role === 'superadmin') return true;

    const capabilities = await this.access.capabilitiesOf(user);
    if (!capabilities.has(required)) {
      throw new ForbiddenException(
        'Seu acesso não inclui esta ação. Fale com o proprietário da loja.',
      );
    }
    return true;
  }
}
