import { ExecutionContext, Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

/**
 * Autenticação OPCIONAL: se houver um Bearer token válido, popula `req.user`;
 * se não houver (ou for inválido), segue como convidado sem lançar erro.
 * Usado no checkout — o cliente pode comprar logado ou como visitante.
 */
@Injectable()
export class OptionalJwtAuthGuard extends AuthGuard('jwt') {
  canActivate(context: ExecutionContext) {
    return super.canActivate(context);
  }

  // Não lança quando não há usuário; apenas retorna undefined.
  handleRequest<TUser = unknown>(_err: unknown, user: TUser): TUser {
    return user || (undefined as TUser);
  }
}
