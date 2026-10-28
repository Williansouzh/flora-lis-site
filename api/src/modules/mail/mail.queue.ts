import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue, Worker, type Job } from 'bullmq';
import IORedis from 'ioredis';

/** E-mail já RENDERIZADO no contexto do tenant — o worker só entrega. */
export interface MailMessage {
  from: string;
  to: string;
  subject: string;
  html: string;
}

// Sem `:` — o BullMQ usa o caractere como separador de chave e recusa o nome
// no construtor, o que derrubaria a API no boot assim que o Redis fosse ligado.
export const QUEUE_NAME = 'mail-send';

/**
 * Teto para enfileirar. Com `maxRetriesPerRequest: null` (exigido pelo BullMQ)
 * o ioredis segura o comando até o Redis voltar — sem teto, um Redis fora do ar
 * travaria o envio para sempre em vez de cair no inline do MailTransport.
 */
export const ENQUEUE_TIMEOUT_MS = 2_000;

/**
 * Fila de envio de e-mail (BullMQ sobre Redis).
 *
 * Os crons percorrem todas as lojas mandando e-mail INLINE — sob volume, um
 * SMTP lento trava o tick inteiro (e o lock do cron fica retido). Aqui o cron
 * só enfileira (rápido) e um worker entrega em segundo plano, com retry/backoff
 * próprios do BullMQ.
 *
 * A mensagem enfileirada é o e-mail JÁ RENDERIZADO (assunto/HTML/remetente
 * resolvidos com o contexto de tenant do chamador), então o worker não depende
 * de contexto ambiente para entregar.
 *
 * Sem `REDIS_URL` (ou sem SMTP) tudo fica desabilitado e nenhuma conexão é
 * aberta — o MailService cai no envio inline, idêntico a antes.
 */
@Injectable()
export class MailQueue implements OnModuleDestroy {
  private readonly logger = new Logger(MailQueue.name);
  private readonly redisUrl?: string;
  private readonly queue?: Queue<MailMessage>;
  private queueConnection?: IORedis;
  private workerConnection?: IORedis;
  private worker?: Worker<MailMessage>;

  constructor(config: ConfigService) {
    const redisUrl = config.get<string>('redisUrl');
    const smtpEnabled = !!config.get<string>('smtpHost');
    // Sem SMTP não há o que entregar; sem Redis não há fila. Em qualquer um dos
    // casos, nem abrimos conexão — o envio inline do MailService dá conta.
    if (!redisUrl || !smtpEnabled) return;

    this.redisUrl = redisUrl;
    this.queueConnection = new IORedis(redisUrl, { maxRetriesPerRequest: null });
    this.queueConnection.on('error', (err) =>
      this.logger.warn(`Redis (fila de e-mail): ${err.message}`),
    );
    this.queue = new Queue<MailMessage>(QUEUE_NAME, {
      connection: this.queueConnection,
      defaultJobOptions: {
        attempts: 5,
        backoff: { type: 'exponential', delay: 10_000 },
        removeOnComplete: 1000,
        removeOnFail: 5000,
      },
    });
    this.logger.log('Fila de e-mail habilitada (BullMQ/Redis).');
  }

  get isEnabled(): boolean {
    return this.queue !== undefined;
  }

  /** Enfileira o e-mail renderizado. Lança se a fila não estiver disponível. */
  async add(message: MailMessage): Promise<void> {
    if (!this.queue) throw new Error('Fila de e-mail não habilitada.');
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error('Redis não respondeu a tempo.')),
        ENQUEUE_TIMEOUT_MS,
      );
    });
    try {
      await Promise.race([this.queue.add('send', message), timeout]);
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Registra o worker que consome a fila (chamado uma vez pelo MailService). O
   * worker usa conexão dedicada por causa dos comandos bloqueantes do BullMQ.
   */
  process(handler: (message: MailMessage) => Promise<void>): void {
    if (!this.redisUrl || this.worker) return;
    this.workerConnection = new IORedis(this.redisUrl, {
      maxRetriesPerRequest: null,
    });
    this.worker = new Worker<MailMessage>(
      QUEUE_NAME,
      (job: Job<MailMessage>) => handler(job.data),
      { connection: this.workerConnection, concurrency: 5 },
    );
    this.worker.on('failed', (job, err) => {
      this.logger.warn(
        `E-mail para ${job?.data.to ?? '?'} falhou (tentativa ${
          job?.attemptsMade ?? 0
        }): ${err.message}`,
      );
    });
  }

  async onModuleDestroy(): Promise<void> {
    // Em ordem, não em paralelo: dar `quit` na conexão enquanto o worker ainda
    // fecha deixa o `close` pendurado para sempre, e o deploy esperava o
    // SIGKILL do Docker. Cada passo tolera falha para não prender os seguintes.
    const steps: (() => Promise<unknown> | undefined)[] = [
      () => this.worker?.close(),
      () => this.queue?.close(),
      () => this.queueConnection?.quit(),
      () => this.workerConnection?.quit(),
    ];
    for (const step of steps) {
      await Promise.resolve()
        .then(step)
        .catch(() => undefined);
    }
  }
}
