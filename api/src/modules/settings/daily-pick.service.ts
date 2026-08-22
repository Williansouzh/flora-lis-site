import { Injectable } from '@nestjs/common';
import { ProductsRepository } from '../products/products.repository';
import { ProductDocument } from '../products/schemas/product.schema';
import { SettingsService } from './settings.service';
import { storeTimeZone } from '../delivery-capacity/delivery-windows';

/*
 * O fuso agora vem de `tenant.timeZone` (ver storeTimeZone). O que NÃO pode
 * acontecer é usar o fuso do servidor (UTC no container) nem o do navegador do
 * visitante — "até as 16h" é 16h no relógio DA FLORICULTURA, e um cliente em
 * Lisboa veria um prazo errado.
 */

export interface DailyPick {
  product: ProductDocument;
  /** Instante ABSOLUTO do fim do prazo (ISO com offset). */
  availableUntil: string;
}

@Injectable()
export class DailyPickService {
  constructor(
    private readonly settings: SettingsService,
    private readonly products: ProductsRepository,
  ) {}

  /**
   * Arranjo do dia, se houver um válido AGORA.
   *
   * Devolve `null` — e a seção some — quando: a loja não escolheu nada, o
   * produto saiu do ar ou esgotou, ou o horário de corte já passou. Contagem
   * regressiva que reinicia sozinha à meia-noite seria urgência fabricada; o
   * prazo aqui é real, é o mesmo que decide se dá tempo de entregar hoje.
   */
  async current(): Promise<DailyPick | null> {
    const settings = await this.settings.getSettings();
    const productId = settings.dailyPickProductId?.trim();
    if (!productId) return null;

    const product = await this.products.findById(productId);
    if (!product || !product.isActive || product.stock <= 0) return null;

    const availableUntil = cutoffInstant(settings.deliveryTimeCutoffHour ?? 16);
    if (availableUntil.getTime() <= Date.now()) return null;

    return { product, availableUntil: availableUntil.toISOString() };
  }
}

/**
 * Instante UTC correspondente a "hoje, às `hour`h" no fuso da loja.
 *
 * O offset é lido do próprio Intl em vez de constante: assim continua correto
 * com horário de verão em qualquer fuso — o que passou a importar agora que o
 * fuso é por-tenant e nem toda região é UTC-3 o ano todo como o Brasil.
 */
function cutoffInstant(hour: number): Date {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: storeTimeZone(),
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZoneName: 'longOffset',
  }).formatToParts(now);

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const date = `${get('year')}-${get('month')}-${get('day')}`;
  // "GMT-03:00" → "-03:00"; "GMT" (offset zero) → "+00:00".
  const offset = get('timeZoneName').replace('GMT', '') || '+00:00';

  return new Date(`${date}T${String(hour).padStart(2, '0')}:00:00${offset}`);
}
