import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import * as Sentry from '@sentry/node';
import { Request, Response } from 'express';
import { currentRequestId } from '../request-context';
import { currentTenant } from '../tenant-context';
import { AccountLockedException } from '../../modules/auth/account-locked.exception';
import {
  applyApiVersionHeaders,
  errorCodeForStatus,
  isV1Request,
  responseMeta,
} from '../api-contract';

/**
 * Filtro global de exceções. Padroniza o corpo de erro em
 * `{ statusCode, error, message, issues? }`. O campo `error` carrega a mensagem
 * legível que o frontend já consome (`data.error`); `issues` traz os detalhes
 * de validação. Erros não-HTTP viram 500 sem vazar detalhes internos.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = 'Erro interno do servidor.';
    let issues: unknown;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const res = exception.getResponse();
      if (typeof res === 'string') {
        message = res;
      } else if (res && typeof res === 'object') {
        const body = res as Record<string, unknown>;
        const rawMessage = body.message;
        if (Array.isArray(rawMessage)) {
          // Erros do ValidationPipe (class-validator) vêm como array.
          message = 'Dados inválidos.';
          issues = rawMessage;
        } else if (typeof rawMessage === 'string') {
          message = rawMessage;
        }
      }
    } else if (exception instanceof Error) {
      this.logger.error(exception.message, exception.stack);
    }

    if (status >= 500) {
      this.reportToSentry(exception, request);
    }
    if (exception instanceof AccountLockedException) {
      response.setHeader('Retry-After', exception.retryAfterSeconds);
    }

    const requestId = currentRequestId();
    applyApiVersionHeaders(request, response);
    if (isV1Request(request)) {
      response.status(status).json({
        error: {
          code: errorCodeForStatus(status),
          message,
          ...(issues ? { issues } : {}),
        },
        meta: responseMeta(),
      });
      return;
    }

    response.status(status).json({
      statusCode: status,
      error: message,
      message,
      ...(requestId ? { requestId } : {}),
      ...(issues ? { issues } : {}),
    });
  }

  /**
   * Envia o erro ao Sentry MARCADO com a loja de origem.
   *
   * Sem a tag, "erro 500 no checkout" com 50 lojas no ar é intriável: não dá
   * para saber se é um bug geral ou a configuração de uma loja só. Com ela, o
   * Sentry agrupa e filtra por `tenant`, e dá para responder ao lojista certo.
   */
  private reportToSentry(exception: unknown, request: Request): void {
    if (!process.env.SENTRY_DSN) return;

    const tenant = currentTenant();
    const requestId = currentRequestId();
    Sentry.withScope((scope) => {
      if (tenant) {
        scope.setTag('tenant', tenant.slug);
        scope.setTag('tenant_plan', tenant.plan);
        scope.setContext('tenant', {
          id: tenant.tenantId,
          slug: tenant.slug,
          name: tenant.name,
          plan: tenant.plan,
        });
      } else {
        // Request de plataforma (signup, superadmin) ou host não resolvido.
        scope.setTag('tenant', 'none');
      }
      scope.setTag('route', `${request.method} ${request.route?.path ?? request.url}`);
      if (requestId) {
        scope.setTag('request_id', requestId);
        scope.setContext('request', { requestId });
      }
      Sentry.captureException(exception);
    });
  }
}
