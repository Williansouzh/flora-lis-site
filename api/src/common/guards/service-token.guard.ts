import { timingSafeEqual } from 'node:crypto';
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { SERVICE_ONLY_KEY } from '../decorators/service-only.decorator';

/**
 * Autoriza as rotas de serviço (`@ServiceOnly`) pela credencial máquina-a-
 * máquina configurada no ambiente.
 *
 * Sem credencial configurada, a rota fica **fechada**: canal desligado é o
 * estado seguro. A comparação é de tempo constante e o token nunca é logado.
 * Dois valores são aceitos para permitir rotação sem derrubar o serviço.
 */
@Injectable()
export class ServiceTokenGuard implements CanActivate {
  private readonly accepted: Buffer[];

  constructor(
    private readonly reflector: Reflector,
    config: ConfigService,
  ) {
    this.accepted = [
      config.get<string>('channelServiceToken'),
      config.get<string>('channelServiceTokenPrevious'),
    ]
      .map((token) => token?.trim())
      .filter((token): token is string => !!token)
      .map((token) => Buffer.from(token));
  }

  canActivate(context: ExecutionContext): boolean {
    const serviceOnly = this.reflector.getAllAndOverride<boolean>(
      SERVICE_ONLY_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!serviceOnly) return true;

    const header = context
      .switchToHttp()
      .getRequest<Request>()
      .headers.authorization?.trim();
    const presented = header?.toLowerCase().startsWith('bearer ')
      ? header.slice(7).trim()
      : '';
    if (!presented || this.accepted.length === 0) {
      throw new UnauthorizedException('Credencial de serviço inválida.');
    }

    const candidate = Buffer.from(presented);
    const matches = this.accepted.some(
      (token) =>
        token.length === candidate.length && timingSafeEqual(token, candidate),
    );
    if (!matches) {
      throw new UnauthorizedException('Credencial de serviço inválida.');
    }
    return true;
  }
}
