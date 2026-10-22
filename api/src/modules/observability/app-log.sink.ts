import { ConsoleLogger } from '@nestjs/common';
import { currentRequestId } from 'src/common/request-context';
import { currentTenant } from 'src/common/tenant-context';
import type { AppLogLevel } from './schemas/app-log.schema';

export interface AppLogEntry {
  level: AppLogLevel;
  context: string;
  message: string;
  stack: string;
  tenantSlug: string;
  requestId: string;
  createdAt: Date;
}

type Writer = (entries: AppLogEntry[]) => Promise<unknown>;

const MAX_MESSAGE = 2_000;
const MAX_STACK = 8_000;
/** Teto do buffer: com o banco fora do ar, descartamos os mais antigos. */
const MAX_BUFFERED = 1_000;
const FLUSH_AT = 100;
const FLUSH_INTERVAL_MS = 2_000;
const STACK_FORMAT = /\n\s+at /;

function truncate(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max)}…` : value;
}

function stringify(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value instanceof Error) return value.message;
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}

/**
 * Converte os argumentos do `Logger` do Nest numa entrada. Segue a mesma
 * convenção do `ConsoleLogger`: o último parâmetro string é o contexto e, em
 * `error`, o primeiro parâmetro restante é o stack.
 */
export function toAppLogEntry(
  level: AppLogLevel,
  message: unknown,
  optionalParams: unknown[],
): AppLogEntry {
  const params = [...optionalParams];
  const last = params[params.length - 1];
  // Um stack sozinho (`Logger.error(msg, err.stack)`) não é contexto.
  const context =
    typeof last === 'string' && !STACK_FORMAT.test(last)
      ? (params.pop() as string)
      : '';

  let stack = '';
  if (message instanceof Error) {
    stack = message.stack ?? '';
  } else if (typeof params[0] === 'string') {
    stack = params[0];
  }

  return {
    level,
    context,
    message: truncate(stringify(message), MAX_MESSAGE),
    stack: truncate(stack, MAX_STACK),
    tenantSlug: currentTenant()?.slug ?? '',
    requestId: currentRequestId() ?? '',
    createdAt: new Date(),
  };
}

/**
 * Buffer entre o logger e o Mongo. O logger existe antes do Nest (e do banco)
 * subir, então guarda as entradas até o `AppLogService` plugar o writer.
 *
 * Falha de escrita NUNCA passa pelo `Logger`: logar o erro do log geraria uma
 * nova entrada, que falharia de novo, em laço.
 */
class AppLogSink {
  private buffer: AppLogEntry[] = [];
  private writer: Writer | null = null;
  private timer: NodeJS.Timeout | null = null;
  private flushing = false;

  capture(entry: AppLogEntry): void {
    this.buffer.push(entry);
    if (this.buffer.length > MAX_BUFFERED) {
      this.buffer.splice(0, this.buffer.length - MAX_BUFFERED);
    }
    if (!this.writer) return;
    if (this.buffer.length >= FLUSH_AT) {
      void this.flush();
    } else if (!this.timer) {
      this.timer = setTimeout(() => void this.flush(), FLUSH_INTERVAL_MS);
      this.timer.unref();
    }
  }

  attach(writer: Writer): void {
    this.writer = writer;
    if (this.buffer.length > 0) void this.flush();
  }

  async detach(): Promise<void> {
    await this.flush();
    this.writer = null;
  }

  async flush(): Promise<void> {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (!this.writer || this.flushing || this.buffer.length === 0) return;
    this.flushing = true;
    const batch = this.buffer;
    this.buffer = [];
    try {
      await this.writer(batch);
    } catch (err) {
      process.stderr.write(
        `[AppLogSink] falha ao gravar ${batch.length} log(s): ${(err as Error).message}\n`,
      );
    } finally {
      this.flushing = false;
    }
  }
}

export const appLogSink = new AppLogSink();

/**
 * `ConsoleLogger` que, além de imprimir, envia warn/error/fatal ao sink.
 * Desligável com `APP_LOG_PERSIST=false`.
 */
export class PersistentLogger extends ConsoleLogger {
  private readonly persist = process.env.APP_LOG_PERSIST !== 'false';

  warn(message: unknown, ...optionalParams: unknown[]): void {
    super.warn(message, ...optionalParams);
    if (this.persist) appLogSink.capture(toAppLogEntry('warn', message, optionalParams));
  }

  error(message: unknown, ...optionalParams: unknown[]): void {
    super.error(message, ...optionalParams);
    if (this.persist) appLogSink.capture(toAppLogEntry('error', message, optionalParams));
  }

  fatal(message: unknown, ...optionalParams: unknown[]): void {
    super.fatal(message, ...optionalParams);
    if (this.persist) appLogSink.capture(toAppLogEntry('fatal', message, optionalParams));
  }
}
