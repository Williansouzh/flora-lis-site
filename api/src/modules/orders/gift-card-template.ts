import { BadRequestException } from '@nestjs/common';
import type { GiftCardTemplate } from '../settings/schemas/settings.schema';
import type { GiftCardTemplateSnapshot } from './schemas/order.schema';

/**
 * Copia para o pedido o modelo de cartão que o cliente escolheu.
 *
 * Sem `templateId`, o cartão é só texto (clientes antigos, lojas sem modelos).
 * Com um id que não existe ou foi desligado, o pedido é RECUSADO em vez de
 * seguir sem modelo: a prévia mostrou um cartão, e entregar outro é a mesma
 * promessa quebrada que o frete cotado evita (D-016).
 */
export function resolveGiftCardTemplate(
  templates: GiftCardTemplate[] | undefined,
  templateId: string | undefined,
): GiftCardTemplateSnapshot | null {
  if (!templateId) return null;
  const template = (templates ?? []).find(
    (candidate) => candidate.id === templateId && candidate.active,
  );
  if (!template) {
    throw new BadRequestException(
      'O modelo de cartão escolhido não está mais disponível. Escolha outro modelo.',
    );
  }
  return {
    id: template.id,
    name: template.name,
    frontImage: template.frontImage,
    backImage: template.backImage ?? '',
    finish: template.finish,
    textBox: {
      x: template.textBox.x,
      y: template.textBox.y,
      w: template.textBox.w,
      h: template.textBox.h,
    },
    inkColor: template.inkColor,
    widthMm: template.widthMm,
    heightMm: template.heightMm,
  };
}
