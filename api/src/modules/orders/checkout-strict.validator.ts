import { BadRequestException, Injectable } from '@nestjs/common';
import { AvailabilityService } from '../availability/availability.service';

export interface StrictCheckoutItem {
  variantId: string | null;
  quantity: number;
}

export interface StrictCheckoutInput {
  deliveryMethod: 'entrega' | 'retirada';
  deliveryDate: string | null;
  deliveryPromiseId?: string;
  availabilityQuoteIds?: string[];
  items: StrictCheckoutItem[];
}

/**
 * Checkout estrito (D-008/D-013): o pedido só fecha com as cotações que a
 * vitrine mostrou ao comprador.
 *
 * Fica separado do checkout de propósito — a regra é uma decisão de contrato
 * por loja, e o caminho legado precisa continuar legível ao lado dela.
 */
@Injectable()
export class CheckoutStrictValidator {
  constructor(private readonly availability: AvailabilityService) {}

  async assert(enabled: boolean, input: StrictCheckoutInput): Promise<void> {
    if (!enabled) return;

    if (input.deliveryMethod === 'entrega' && !input.deliveryPromiseId) {
      throw new BadRequestException(
        'Informe a cotação de entrega (deliveryPromiseId) para fechar o pedido.',
      );
    }
    if (!input.deliveryDate) {
      throw new BadRequestException(
        'Informe a data de entrega para validar a disponibilidade.',
      );
    }

    const quoteIds = input.availabilityQuoteIds ?? [];
    for (const [index, item] of input.items.entries()) {
      /*
       * Item sem identidade de variação não tem o que cotar: a cotação de
       * material é por variant. Enquanto houver produto sem variação, ele
       * segue pelo caminho legado — completar essa identidade é assunto do
       * incremento de variants, não deste.
       */
      if (!item.variantId) continue;

      const quoteId = quoteIds[index];
      if (!quoteId) {
        throw new BadRequestException(
          `Informe a cotação de disponibilidade do item ${index + 1}.`,
        );
      }
      await this.availability.assertUsable(quoteId, {
        variantId: item.variantId,
        quantity: item.quantity,
        targetDate: input.deliveryDate,
      });
    }
  }
}
