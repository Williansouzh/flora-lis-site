import { HttpException, HttpStatus } from '@nestjs/common';
import type { ErrorCode } from './error-codes';

/** Valores para a tradução interpolar no frontend. */
export type ErrorParams = Record<string, string | number | boolean>;

/** Um problema de validação, sem prosa — o frontend traduz. */
export interface ValidationIssue {
  field: string;
  constraint: string;
  params?: ErrorParams;
}

/**
 * Exceção de negócio com CÓDIGO SEMÂNTICO.
 *
 * A diferença para as exceções do Nest (`BadRequestException` e afins) é que
 * o código não é derivado do status: "cupom expirado", "cupom esgotado" e
 * "cupom já usado" são todos 400, mas chegam ao cliente como códigos
 * distintos, e não como três frases em português que o frontend teria de
 * comparar por texto.
 *
 * `message` continua existindo e continua em pt-BR — mas é DIAGNÓSTICO, não
 * contrato: vai para o log e para o Sentry, e serve de fallback quando o
 * frontend ainda não tem tradução para o código. O OpenAPI a documenta como
 * sujeita a mudança sem versionamento.
 */
export class DomainException extends HttpException {
  constructor(
    readonly code: ErrorCode,
    status: HttpStatus,
    /** Mensagem pt-BR para diagnóstico e fallback. NÃO é contrato. */
    message: string,
    readonly params?: ErrorParams,
    readonly issues?: ValidationIssue[],
  ) {
    super(
      {
        code,
        message,
        ...(params ? { params } : {}),
        ...(issues ? { issues } : {}),
      },
      status,
    );
  }
}

/*
 * Construtores por família. Existem para que o call site diga o que aconteceu
 * — não qual número HTTP corresponde a isso — e para que o status de cada
 * família seja decidido em UM lugar em vez de repetido em centenas.
 */

export const notFound = (
  code: ErrorCode,
  message: string,
  params?: ErrorParams,
): DomainException =>
  new DomainException(code, HttpStatus.NOT_FOUND, message, params);

export const invalid = (
  code: ErrorCode,
  message: string,
  params?: ErrorParams,
): DomainException =>
  new DomainException(code, HttpStatus.BAD_REQUEST, message, params);

export const conflict = (
  code: ErrorCode,
  message: string,
  params?: ErrorParams,
): DomainException =>
  new DomainException(code, HttpStatus.CONFLICT, message, params);

export const forbidden = (
  code: ErrorCode,
  message: string,
  params?: ErrorParams,
): DomainException =>
  new DomainException(code, HttpStatus.FORBIDDEN, message, params);

export const unauthorized = (
  code: ErrorCode,
  message: string,
  params?: ErrorParams,
): DomainException =>
  new DomainException(code, HttpStatus.UNAUTHORIZED, message, params);

/** Falha de validação de DTO. Os detalhes vão em `issues`, sem prosa. */
export const validationFailed = (
  issues: ValidationIssue[],
): DomainException =>
  new DomainException(
    'VALIDATION_FAILED',
    HttpStatus.BAD_REQUEST,
    'Dados inválidos.',
    undefined,
    issues,
  );
