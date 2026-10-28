import type {
  BouquetPreview,
  BouquetPreviewState,
  OrderOrigin,
  OrderStatus,
} from './schemas/order.schema';

/** O recorte das configurações da loja que a regra precisa ler. */
export interface BouquetApprovalPolicy {
  enabled: boolean;
  windowMinutes: number;
  onTimeout: 'ship' | 'hold';
}

export interface BouquetGateInput {
  origin: OrderOrigin;
  status: OrderStatus;
  bouquetPreviews?: BouquetPreview[] | null;
}

/** Status em que a loja ainda pode mostrar o buquê antes do despacho. */
export const BOUQUET_PREVIEW_ALLOWED_STATUSES: readonly OrderStatus[] = [
  'confirmado',
  'em_preparo',
];

/** Saídas da loja que a aprovação segura. */
const GATED_TARGETS: readonly OrderStatus[] = ['em_entrega', 'entregue'];

export function currentBouquetPreview(
  previews: BouquetPreview[] | null | undefined,
): BouquetPreview | null {
  return previews && previews.length > 0 ? previews[previews.length - 1] : null;
}

/**
 * Estado que vale AGORA. Uma rodada `awaiting` com prazo vencido já é
 * `expired` para efeito de regra, mesmo antes de a varredura gravar isso:
 * a loja não fica presa esperando o cron para despachar.
 */
export function effectiveBouquetState(
  preview: BouquetPreview,
  now: Date,
): BouquetPreviewState {
  if (
    preview.state === 'awaiting' &&
    preview.expiresAt.getTime() <= now.getTime()
  ) {
    return 'expired';
  }
  return preview.state;
}

/** A rodada libera o despacho? */
export function bouquetPreviewClearsDispatch(
  preview: BouquetPreview,
  now: Date,
): boolean {
  const state = effectiveBouquetState(preview, now);
  if (state === 'approved' || state === 'released') return true;
  return state === 'expired' && preview.onTimeout === 'ship';
}

/**
 * Motivo para recusar a transição, ou `null` se ela pode seguir. Só olha a
 * SAÍDA da loja (em entrega/entregue) de um pedido online que ainda não saiu:
 * venda de balcão é entregue na mão e cancelamento nunca é bloqueado.
 */
export function bouquetDispatchBlocker(
  order: BouquetGateInput,
  target: OrderStatus,
  policy: BouquetApprovalPolicy,
  now: Date,
): string | null {
  if (!policy.enabled) return null;
  if (order.origin === 'pdv') return null;
  if (!GATED_TARGETS.includes(target)) return null;
  if (GATED_TARGETS.includes(order.status)) return null;

  const preview = currentBouquetPreview(order.bouquetPreviews);
  if (!preview) {
    return 'Envie a foto do buquê pronto para o cliente aprovar antes de despachar.';
  }
  if (bouquetPreviewClearsDispatch(preview, now)) return null;

  const state = effectiveBouquetState(preview, now);
  if (state === 'awaiting') {
    const minutes = Math.max(
      1,
      Math.ceil((preview.expiresAt.getTime() - now.getTime()) / 60_000),
    );
    return `Aguardando o cliente aprovar a foto do buquê (até ${minutes} min).`;
  }
  if (state === 'changes_requested') {
    return 'O cliente pediu ajustes no buquê: envie uma nova foto ou libere o envio.';
  }
  return 'O prazo de aprovação terminou sem resposta: libere o envio manualmente.';
}
