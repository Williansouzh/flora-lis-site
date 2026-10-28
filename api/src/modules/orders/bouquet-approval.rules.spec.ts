import { bouquetDispatchBlocker, effectiveBouquetState } from './bouquet-approval.rules';
import type { BouquetPreview } from './schemas/order.schema';

const NOW = new Date('2026-10-28T12:00:00Z');
const policy = { enabled: true, windowMinutes: 10, onTimeout: 'ship' as const };

function preview(overrides: Partial<BouquetPreview> = {}): BouquetPreview {
  return {
    photoUrl: '/uploads/buque.webp',
    storeNote: '',
    state: 'awaiting',
    sentAt: new Date(NOW.getTime() - 60_000),
    expiresAt: new Date(NOW.getTime() + 5 * 60_000),
    onTimeout: 'ship',
    customerComment: '',
    decidedAt: null,
    decidedBy: '',
    sentBy: 'loja@x.com',
    ...overrides,
  };
}

const order = (previews: BouquetPreview[] = []) => ({
  origin: 'online' as const,
  status: 'em_preparo' as const,
  bouquetPreviews: previews,
});

describe('bouquetDispatchBlocker', () => {
  it('não bloqueia com a aprovação desligada', () => {
    expect(
      bouquetDispatchBlocker(order(), 'em_entrega', { ...policy, enabled: false }, NOW),
    ).toBeNull();
  });

  it('exige foto antes de despachar', () => {
    expect(bouquetDispatchBlocker(order(), 'em_entrega', policy, NOW)).toMatch(/foto/);
  });

  it('nunca bloqueia cancelamento nem venda de balcão', () => {
    expect(bouquetDispatchBlocker(order(), 'cancelado', policy, NOW)).toBeNull();
    expect(
      bouquetDispatchBlocker({ ...order(), origin: 'pdv' }, 'entregue', policy, NOW),
    ).toBeNull();
  });

  it('não volta a bloquear quem já saiu para entrega', () => {
    expect(
      bouquetDispatchBlocker({ ...order(), status: 'em_entrega' }, 'entregue', policy, NOW),
    ).toBeNull();
  });

  it('segura enquanto o cliente ainda pode responder', () => {
    expect(bouquetDispatchBlocker(order([preview()]), 'em_entrega', policy, NOW)).toMatch(
      /5 min/,
    );
  });

  it('libera aprovado, liberado pela loja ou vencido no modo seguir', () => {
    for (const p of [
      preview({ state: 'approved' }),
      preview({ state: 'released' }),
      preview({ expiresAt: new Date(NOW.getTime() - 1) }),
    ]) {
      expect(bouquetDispatchBlocker(order([p]), 'em_entrega', policy, NOW)).toBeNull();
    }
  });

  it('vencido no modo segurar e pedido de ajuste continuam bloqueando', () => {
    const held = preview({ expiresAt: new Date(NOW.getTime() - 1), onTimeout: 'hold' });
    expect(bouquetDispatchBlocker(order([held]), 'em_entrega', policy, NOW)).toMatch(/libere/);
    expect(
      bouquetDispatchBlocker(
        order([preview({ state: 'changes_requested' })]),
        'em_entrega',
        policy,
        NOW,
      ),
    ).toMatch(/ajustes/);
  });

  it('vale a rodada mais recente', () => {
    const rounds = [preview({ state: 'changes_requested' }), preview({ state: 'approved' })];
    expect(bouquetDispatchBlocker(order(rounds), 'entregue', policy, NOW)).toBeNull();
  });
});

describe('effectiveBouquetState', () => {
  it('trata prazo vencido como vencido antes da varredura', () => {
    expect(effectiveBouquetState(preview({ expiresAt: NOW }), NOW)).toBe('expired');
  });
});
