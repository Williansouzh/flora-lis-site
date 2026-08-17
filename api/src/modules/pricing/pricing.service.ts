import { Injectable } from '@nestjs/common';
import type { PriceQuote, PriceQuoteInput } from './pricing.contracts';
import { quotePrice } from './pricing.engine';

/** Porta interna para os workflows que precisam de precificação server-side. */
@Injectable()
export class PricingService {
  quote(input: PriceQuoteInput): PriceQuote {
    return quotePrice(input);
  }
}
