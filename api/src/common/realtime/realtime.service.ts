import { createHash, randomUUID } from 'node:crypto';
import type { IncomingMessage, Server as HttpServer } from 'node:http';
import type { Duplex } from 'node:stream';
import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import Redis from 'ioredis';
import type { Role } from '../roles';

export interface RealtimeEvent {
  id: string;
  type: string;
  tenantId: string;
  aggregateId: string;
  occurredAt: string;
  payload: Record<string, unknown>;
}

interface Client { socket: Duplex; tenantId: string; role: Role; orderId?: string }

/** WebSocket de invalidação: REST continua sendo a fonte oficial do snapshot. */
@Injectable()
export class RealtimeService implements OnModuleDestroy {
  private readonly logger = new Logger(RealtimeService.name);
  private readonly clients = new Set<Client>();
  private readonly senderId = randomUUID();
  private readonly publisher?: Redis;
  private readonly subscriber?: Redis;

  constructor(private readonly jwt: JwtService, config: ConfigService) {
    const url = config.get<string>('redisUrl');
    if (!url) return;
    this.publisher = new Redis(url, { maxRetriesPerRequest: 2, enableOfflineQueue: false });
    this.subscriber = new Redis(url, { maxRetriesPerRequest: 2, enableOfflineQueue: false });
    for (const connection of [this.publisher, this.subscriber]) {
      connection.on('error', (error) => this.logger.warn(`Realtime Redis: ${error.message}`));
    }
    this.subscriber.on('message', (_channel, message) => {
      try {
        const parsed = JSON.parse(message) as { senderId?: string; event?: RealtimeEvent };
        if (parsed.senderId !== this.senderId && parsed.event) this.broadcast(parsed.event);
      } catch { this.logger.warn('Mensagem realtime inválida recebida do Redis.'); }
    });
    // Assina só com a conexão pronta: com `enableOfflineQueue: false` o
    // `subscribe` antes disso rejeita na hora, e a rejeição solta derrubava o
    // processo no boot. `ready` volta a cada reconexão; assinar de novo é inócuo.
    const subscriber = this.subscriber;
    subscriber.on('ready', () => {
      subscriber.subscribe('flora:realtime').catch((error: unknown) =>
        this.logger.warn(`Assinatura realtime falhou: ${errorMessage(error)}`),
      );
    });
  }

  attach(server: HttpServer): void {
    server.on('upgrade', (request, socket) => {
      const path = new URL(request.url ?? '/', 'http://realtime.local').pathname;
      if (path === '/api/v1/realtime' || path === '/api/realtime') void this.accept(request, socket);
    });
  }

  publish(event: RealtimeEvent): void {
    this.broadcast(event);
    if (this.publisher) {
      void this.publisher.publish('flora:realtime', JSON.stringify({ senderId: this.senderId, event }))
        .catch((error: unknown) => this.logger.warn(`Publicação realtime falhou: ${errorMessage(error)}`));
    }
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.allSettled([this.publisher?.quit(), this.subscriber?.quit()]);
  }

  private broadcast(event: RealtimeEvent): void {
    const message = frame(JSON.stringify({ event }));
    for (const client of this.clients) {
      if (client.tenantId !== event.tenantId || (client.orderId && client.orderId !== event.aggregateId)) continue;
      try { client.socket.write(message); } catch { this.remove(client); }
    }
  }

  private async accept(request: IncomingMessage, socket: Duplex): Promise<void> {
    const url = new URL(request.url ?? '/', 'http://realtime.local');
    const ticket = url.searchParams.get('ticket');
    const token = readCookie(request.headers.cookie, 'flora_session');
    const key = request.headers['sec-websocket-key'];
    if (typeof key !== 'string') return reject(socket, 400);
    let payload: { sub?: string; tenantId?: string; role?: Role };
    let orderId: string | undefined;
    try {
      if (ticket) {
        const publicTicket = await this.jwt.verifyAsync<{ purpose?: string; orderId?: string; tenantId?: string }>(ticket);
        if (publicTicket.purpose !== 'order-realtime' || !publicTicket.orderId || !publicTicket.tenantId) return reject(socket, 403);
        payload = { sub: `public:${publicTicket.orderId}`, tenantId: publicTicket.tenantId, role: 'customer' };
        orderId = publicTicket.orderId;
      } else if (token) payload = await this.jwt.verifyAsync(token);
      else return reject(socket, 401);
    } catch { return reject(socket, 401); }
    const allowed: Role[] = ['superadmin', 'master', 'gerente', 'caixa', 'customer'];
    if (!payload.sub || !payload.tenantId || !payload.role || !allowed.includes(payload.role)) return reject(socket, 403);

    socket.write([
      'HTTP/1.1 101 Switching Protocols', 'Upgrade: websocket', 'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')}`, '\r\n',
    ].join('\r\n'));
    const client: Client = { socket, tenantId: payload.tenantId, role: payload.role, orderId };
    this.clients.add(client);
    socket.on('data', (chunk: Buffer) => {
      const opcode = chunk[0] & 0x0f;
      if (opcode === 0x8) this.remove(client);
      if (opcode === 0x9) socket.write(frame('', 0xA));
    });
    socket.on('close', () => this.remove(client));
    socket.on('error', () => this.remove(client));
    socket.write(frame(JSON.stringify({ ready: true })));
    this.logger.debug(`Cliente realtime conectado (${this.clients.size}).`);
  }

  private remove(client: Client): void {
    this.clients.delete(client);
    if (!client.socket.destroyed) client.socket.destroy();
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'erro desconhecido';
}

function readCookie(header: string | undefined, name: string): string | undefined {
  return header?.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${name}=`))?.slice(name.length + 1);
}

function reject(socket: Duplex, status: number): void {
  socket.end(`HTTP/1.1 ${status} Unauthorized\r\nConnection: close\r\n\r\n`);
}

function frame(value: string, opcode = 0x1): Buffer {
  const body = Buffer.from(value);
  const header = body.length < 126
    ? Buffer.from([0x80 | opcode, body.length])
    : Buffer.from([0x80 | opcode, 126, body.length >> 8, body.length & 0xff]);
  return Buffer.concat([header, body]);
}
