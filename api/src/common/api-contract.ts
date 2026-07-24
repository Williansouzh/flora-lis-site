import {
  VERSION_NEUTRAL,
  VersioningType,
  type INestApplication,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { currentRequestId } from './request-context';

export const API_GLOBAL_PREFIX = 'api';
export const API_CURRENT_VERSION = '1';
export const API_LEGACY_SUNSET = 'Sun, 31 Jan 2027 23:59:59 GMT';

export interface ApiResponseMeta {
  requestId?: string;
  timestamp: string;
  version: typeof API_CURRENT_VERSION;
}

export interface ApiSuccessEnvelope<T> {
  data: T;
  meta: ApiResponseMeta;
}

export interface ApiErrorEnvelope {
  error: {
    code: string;
    message: string;
    issues?: unknown;
  };
  meta: ApiResponseMeta;
}

/**
 * Rotas sem decorator explícito ficam disponíveis em `/api/v1/*` e, durante
 * a janela de migração, também em `/api/*`.
 */
export function configureApiRouting(app: INestApplication): void {
  app.setGlobalPrefix(API_GLOBAL_PREFIX);
  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: [API_CURRENT_VERSION, VERSION_NEUTRAL],
  });
}

export function isV1Request(request: Request): boolean {
  return request.originalUrl === '/api/v1' ||
    request.originalUrl.startsWith('/api/v1/');
}

export function responseMeta(): ApiResponseMeta {
  const requestId = currentRequestId();
  return {
    ...(requestId ? { requestId } : {}),
    timestamp: new Date().toISOString(),
    version: API_CURRENT_VERSION,
  };
}

export function applyApiVersionHeaders(
  request: Request,
  response: Response,
): void {
  if (isV1Request(request)) {
    response.setHeader('X-API-Version', API_CURRENT_VERSION);
    return;
  }

  response.setHeader('X-API-Version', 'legacy');
  response.setHeader('Deprecation', 'true');
  response.setHeader('Sunset', API_LEGACY_SUNSET);
  const path = request.originalUrl.split('?', 1)[0];
  const successor =
    path === '/api' ? '/api/v1' : `/api/v1${path.slice('/api'.length)}`;
  response.setHeader('Link', `<${successor}>; rel="successor-version"`);
}

export function errorCodeForStatus(status: number): string {
  if (status === 400) return 'VALIDATION_ERROR';
  if (status === 401) return 'AUTHENTICATION_REQUIRED';
  if (status === 403) return 'FORBIDDEN';
  if (status === 404) return 'NOT_FOUND';
  if (status === 409) return 'CONFLICT';
  if (status === 413) return 'PAYLOAD_TOO_LARGE';
  if (status === 429) return 'RATE_LIMITED';
  if (status >= 500) return 'INTERNAL_ERROR';
  return 'HTTP_ERROR';
}
