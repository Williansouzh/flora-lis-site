import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Types } from 'mongoose';
import { CompositionsRepository } from '../compositions/compositions.repository';
import { OutboxRepository } from '../outbox/outbox.repository';
import { StockBalanceService } from '../stock/stock-balance.service';
import { VariantInventoryLinksRepository } from '../inventory/variant-inventory-links.repository';
import { AvailabilityRepository } from './availability.repository';
import {
  evaluateAvailability,
  type MaterialRequirement,
  type MaterialSupply,
} from './availability.evaluator';
import { AvailabilityQuoteDocument } from './schemas/availability-quote.schema';

/** Cotação é leitura: vale uma hora e não segura nada. */
const QUOTE_TTL_MS = 60 * 60_000;
const CALENDAR_DATE = /^\d{4}-\d{2}-\d{2}$/;

export interface AvailabilityQuoteInput {
  variantId: string;
  quantity: number;
  targetDate: string;
}

/**
 * Cotação de disponibilidade material (D-013).
 *
 * Responde "dá para produzir isto nesta data?" somando receita, saldo livre e
 * validade de lote. **Não reserva**: quem segura estoque é o pedido. Uma
 * cotação que reservasse transformaria cada consulta de vitrine em estoque
 * preso.
 */
@Injectable()
export class AvailabilityService {
  constructor(
    private readonly compositions: CompositionsRepository,
    private readonly links: VariantInventoryLinksRepository,
    private readonly balances: StockBalanceService,
    private readonly quotes: AvailabilityRepository,
    private readonly outbox: OutboxRepository,
  ) {}

  async quote(
    input: AvailabilityQuoteInput,
  ): Promise<AvailabilityQuoteDocument> {
    if (!CALENDAR_DATE.test(input.targetDate)) {
      throw new BadRequestException('Data inválida: use o formato AAAA-MM-DD.');
    }
    const targetDate = new Date(`${input.targetDate}T23:59:59.999Z`);

    const { requirements, compositionVersionId } = await this.requirementsOf(
      input.variantId,
    );
    const supplies = await this.suppliesFor(requirements, targetDate);
    const result = evaluateAvailability(requirements, supplies, input.quantity);

    const quote = await this.quotes.create({
      variantId: input.variantId,
      quantity: input.quantity,
      targetDate: input.targetDate,
      compositionVersionId,
      available: result.available,
      maxQuantity: result.maxQuantity,
      shortages: result.shortages,
      reasons: result.reasons,
      expiresAt: new Date(Date.now() + QUOTE_TTL_MS),
    });

    /*
     * Só a recusa vira evento. Publicar toda leitura encheria a outbox de
     * ruído e esconderia justamente o caso que interessa: o pedido que a loja
     * não conseguiu atender.
     */
    if (!result.available) {
      await this.outbox.enqueue({
        type: 'availability.quote.failed',
        aggregateId: String(quote._id),
        deduplicationKey: `availability.quote.failed:${String(quote._id)}`,
        payload: {
          quoteId: String(quote._id),
          variantId: input.variantId,
          quantity: input.quantity,
          targetDate: input.targetDate,
          compositionVersionId,
          maxQuantity: result.maxQuantity,
          reasons: result.reasons,
          shortages: result.shortages,
        },
      });
    }
    return quote;
  }

  /**
   * Valida uma cotação para o checkout estrito: precisa existir, estar no
   * prazo, ser da mesma variação/data e cobrir a quantidade pedida. Cotação
   * que não passa nisso não é promessa de nada.
   */
  async assertUsable(
    quoteId: string,
    expected: { variantId: string; quantity: number; targetDate: string },
  ): Promise<AvailabilityQuoteDocument> {
    const quote = await this.quotes.findById(quoteId);
    if (!quote) {
      throw new BadRequestException('Cotação de disponibilidade não encontrada.');
    }
    if (quote.expiresAt.getTime() <= Date.now()) {
      throw new ConflictException(
        'A cotação de disponibilidade expirou. Refaça a consulta.',
      );
    }
    if (quote.variantId !== expected.variantId) {
      throw new ConflictException(
        'A cotação de disponibilidade não corresponde ao item do pedido.',
      );
    }
    if (quote.targetDate !== expected.targetDate) {
      throw new ConflictException(
        'A cotação de disponibilidade não corresponde à data de entrega.',
      );
    }
    if (!quote.available || quote.maxQuantity < expected.quantity) {
      throw new ConflictException(
        'A quantidade pedida não é produzível para a data cotada.',
      );
    }
    return quote;
  }

  /**
   * O que a variant exige por unidade. Composta usa a receita publicada;
   * simples usa o item de estoque vinculado — nos dois casos a resposta é uma
   * lista de materiais, e o avaliador não precisa saber a diferença.
   */
  private async requirementsOf(variantId: string): Promise<{
    requirements: MaterialRequirement[];
    compositionVersionId: string | null;
  }> {
    const template = await this.compositions.findTemplateByVariantId(variantId);
    if (template && template.status === 'active') {
      const version = await this.compositions.findVersionById(
        template.publishedVersionId,
      );
      if (!version || version.state !== 'published') {
        throw new NotFoundException('A composição ainda não foi publicada.');
      }
      return {
        compositionVersionId: version.id as string,
        requirements: version.lines.map((line) => ({
          inventoryItemId: String(line.inventoryItemId),
          // A perda esperada entra aqui: cotar sem ela é prometer o que a
          // bancada não entrega.
          quantityPerUnit:
            line.quantity * (1 + line.expectedWastePercent / 100),
          required: line.required,
          flexibleGroup: line.flexibleGroup ?? null,
        })),
      };
    }

    const link = await this.links.findByVariantId(variantId);
    if (!link || !link.isActive) {
      throw new NotFoundException(
        'A variação não tem composição publicada nem item de estoque vinculado.',
      );
    }
    return {
      compositionVersionId: null,
      requirements: [
        {
          inventoryItemId: String(link.inventoryItemId),
          quantityPerUnit: 1,
          required: true,
          flexibleGroup: null,
        },
      ],
    };
  }

  private async suppliesFor(
    requirements: MaterialRequirement[],
    targetDate: Date,
  ): Promise<MaterialSupply[]> {
    const ids = [...new Set(requirements.map((entry) => entry.inventoryItemId))];
    const supplies: MaterialSupply[] = [];
    for (const inventoryItemId of ids) {
      if (!Types.ObjectId.isValid(inventoryItemId)) {
        supplies.push({ inventoryItemId, available: 0, usable: 0 });
        continue;
      }
      const supply = await this.balances.supplyFor(
        new Types.ObjectId(inventoryItemId),
        targetDate,
      );
      supplies.push({ inventoryItemId, ...supply });
    }
    return supplies;
  }
}
