import { createHash, randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Types } from 'mongoose';
import { runWithTenant, tenantStoreOf } from 'src/common/tenant-context';
import { OutboxRepository } from '../outbox/outbox.repository';
import { TenantsService } from '../tenants/tenants.service';
import { CustomQuotesRepository } from './custom-quotes.repository';
import { CustomQuoteDocument } from './schemas/custom-quote.schema';

/** Validade padrão do orçamento: preço de flor não vale para sempre. */
const DEFAULT_VALIDITY_DAYS = 7;
const EXPIRY_BATCH = 100;

export interface QuoteLineInput {
  description: string;
  quantity: number;
  unitPrice: number;
}

export interface DraftQuoteInput {
  lines: QuoteLineInput[];
  notes?: string;
}

/**
 * Orçamento versionado de pedido personalizado (D-018).
 *
 * Cada revisão vira uma versão nova, e a resposta do cliente vale para a
 * versão que ele viu. Converter é possível **uma única vez**: o índice único
 * sobre o pedido convertido é o que impede o mesmo orçamento virar duas
 * vendas.
 */
@Injectable()
export class CustomQuotesService {
  private readonly logger = new Logger(CustomQuotesService.name);
  private expiring = false;

  constructor(
    private readonly repo: CustomQuotesRepository,
    private readonly outbox: OutboxRepository,
    private readonly tenants: TenantsService,
  ) {}

  list(requestId: string): Promise<CustomQuoteDocument[]> {
    if (!Types.ObjectId.isValid(requestId)) {
      throw new BadRequestException('Solicitação inválida.');
    }
    return this.repo.listByRequest(new Types.ObjectId(requestId));
  }

  async draft(
    requestId: string,
    input: DraftQuoteInput,
  ): Promise<CustomQuoteDocument> {
    if (!Types.ObjectId.isValid(requestId)) {
      throw new BadRequestException('Solicitação inválida.');
    }
    if (input.lines.length === 0) {
      throw new BadRequestException('Informe ao menos um item do orçamento.');
    }
    const id = new Types.ObjectId(requestId);
    return this.repo.create({
      requestId: id,
      version: await this.repo.nextVersion(id),
      lines: input.lines,
      total: this.totalOf(input.lines),
      notes: (input.notes ?? '').slice(0, 1000),
      state: 'draft',
    });
  }

  /** Corrige o rascunho antes de enviar. Versão publicada não muda mais. */
  async updateDraft(
    id: string,
    input: DraftQuoteInput,
  ): Promise<CustomQuoteDocument> {
    const quote = await this.find(id);
    const updated = await this.repo.updateDraft(quote._id as Types.ObjectId, {
      lines: input.lines,
      total: this.totalOf(input.lines),
      notes: (input.notes ?? '').slice(0, 1000),
    });
    if (!updated) {
      throw new ConflictException(
        'Orçamento já enviado não pode ser alterado: publique uma nova versão.',
      );
    }
    return updated;
  }

  /**
   * Envia ao cliente. O token de resposta volta **uma única vez** aqui; o
   * banco guarda só o hash dele.
   */
  async publish(
    id: string,
    validityDays = DEFAULT_VALIDITY_DAYS,
  ): Promise<{ quote: CustomQuoteDocument; responseToken: string }> {
    const quote = await this.find(id);
    const token = randomBytes(24).toString('base64url');
    const published = await this.repo.publish(
      quote._id as Types.ObjectId,
      this.hash(token),
      new Date(Date.now() + validityDays * 24 * 60 * 60_000),
    );
    if (!published) {
      throw new ConflictException(
        `Orçamento em "${quote.state}" não pode ser enviado de novo.`,
      );
    }
    await this.publishEvent('custom-quote.published', published);
    return { quote: published, responseToken: token };
  }

  /** Resposta do cliente pelo link. Fora do prazo, expira em vez de valer. */
  async decideByToken(
    id: string,
    token: string,
    accept: boolean,
    reason = '',
  ): Promise<CustomQuoteDocument> {
    const quote = await this.find(id);
    if (quote.state !== 'published') {
      throw new ConflictException('Este orçamento já foi respondido.');
    }
    if (!quote.responseTokenHash || quote.responseTokenHash !== this.hash(token)) {
      throw new BadRequestException('Link de resposta inválido.');
    }
    if (quote.validUntil && quote.validUntil.getTime() <= Date.now()) {
      await this.expire(quote);
      throw new ConflictException(
        'Este orçamento venceu. Peça uma nova proposta à loja.',
      );
    }

    const decided = await this.repo.decide(
      quote._id as Types.ObjectId,
      accept ? 'accepted' : 'rejected',
      reason.slice(0, 300),
    );
    if (!decided) throw new ConflictException('Este orçamento já foi respondido.');
    await this.publishEvent(
      accept ? 'custom-quote.accepted' : 'custom-quote.rejected',
      decided,
    );
    return decided;
  }

  /**
   * Liga o orçamento aceito ao pedido criado. A escrita condicional em
   * `accepted` + `convertedOrderId: null` é o que garante conversão única —
   * dois cliques não viram duas vendas.
   */
  async convert(id: string, orderId: string): Promise<CustomQuoteDocument> {
    if (!Types.ObjectId.isValid(orderId)) {
      throw new BadRequestException('Pedido inválido.');
    }
    const quote = await this.find(id);
    const converted = await this.repo.convert(
      quote._id as Types.ObjectId,
      new Types.ObjectId(orderId),
    );
    if (!converted) {
      throw new ConflictException(
        quote.convertedOrderId
          ? 'Este orçamento já virou pedido.'
          : `Orçamento em "${quote.state}" não pode ser convertido: só aceito.`,
      );
    }
    await this.publishEvent('custom-quote.converted', converted);
    return converted;
  }

  async find(id: string): Promise<CustomQuoteDocument> {
    const quote = await this.repo.findById(id);
    if (!quote) throw new NotFoundException('Orçamento não encontrado.');
    return quote;
  }

  /** Orçamento sem resposta vence sozinho; o preço antigo não volta. */
  @Cron('0 * * * *')
  async expireDueQuotes(): Promise<void> {
    if (this.expiring) return;
    this.expiring = true;
    try {
      const tenants = await this.tenants.listActive();
      for (const tenant of tenants) {
        try {
          await runWithTenant(tenantStoreOf(tenant), async () => {
            const due = await this.repo.findExpired(new Date(), EXPIRY_BATCH);
            for (const quote of due) await this.expire(quote);
          });
        } catch (err) {
          this.logger.error(
            `Expiração de orçamentos da loja ${tenant.slug}: ${
              err instanceof Error ? err.message : 'erro desconhecido'
            }`,
          );
        }
      }
    } finally {
      this.expiring = false;
    }
  }

  private async expire(quote: CustomQuoteDocument): Promise<void> {
    const expired = await this.repo.decide(
      quote._id as Types.ObjectId,
      'expired',
      'prazo de validade encerrado',
    );
    if (expired) await this.publishEvent('custom-quote.expired', expired);
  }

  private totalOf(lines: QuoteLineInput[]): number {
    return lines.reduce(
      (sum, line) => sum + line.unitPrice * line.quantity,
      0,
    );
  }

  private hash(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private async publishEvent(
    type:
      | 'custom-quote.published'
      | 'custom-quote.accepted'
      | 'custom-quote.rejected'
      | 'custom-quote.expired'
      | 'custom-quote.converted',
    quote: CustomQuoteDocument,
  ): Promise<void> {
    await this.outbox.enqueue({
      type,
      aggregateId: String(quote._id),
      deduplicationKey: `${type}:${String(quote._id)}`,
      payload: {
        quoteId: String(quote._id),
        requestId: String(quote.requestId),
        version: quote.version,
        total: quote.total,
        state: quote.state,
        validUntil: quote.validUntil,
        convertedOrderId: quote.convertedOrderId
          ? String(quote.convertedOrderId)
          : null,
      },
    });
  }
}
