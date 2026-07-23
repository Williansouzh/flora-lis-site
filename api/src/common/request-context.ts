import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';

interface RequestContextStore {
  requestId: string;
}

const requestContext = new AsyncLocalStorage<RequestContextStore>();
const SAFE_REQUEST_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/;

/**
 * Aceita um identificador propagado pelo proxy somente quando ele é curto e
 * seguro para logs/headers. Valores inválidos são substituídos, evitando log
 * injection e IDs de correlação com cardinalidade/tamanho sem limite.
 */
export function resolveRequestId(value: string | undefined): string {
  return value && SAFE_REQUEST_ID.test(value) ? value : randomUUID();
}

export function runWithRequestContext<T>(
  requestId: string,
  fn: () => T,
): T {
  return requestContext.run({ requestId }, fn);
}

export function currentRequestId(): string | undefined {
  return requestContext.getStore()?.requestId;
}
