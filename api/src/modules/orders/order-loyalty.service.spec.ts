import type { ConfigService } from '@nestjs/config';
import type { LoyaltyProgramService } from '../loyalty/loyalty-program.service';
import type { LoyaltyService } from '../loyalty/loyalty.service';
import type { MailService } from '../mail/mail.service';
import type { ProductsRepository } from '../products/products.repository';
import type { SettingsService } from '../settings/settings.service';
import { OrderLoyaltyService } from './order-loyalty.service';
import type { OrdersRepository } from './orders.repository';
import type { OrderDocument } from './schemas/order.schema';

const ORDER = {
  id: 'order-1',
  status: 'entregue',
  customerEmail: 'cliente@exemplo.com',
  customerName: 'Ana',
  customerPhone: '85999990000',
  customerId: null,
  loyaltyAccountId: 'account-1',
  subtotal: 20_000,
  discount: 2000,
  cashbackUsed: 1000,
  items: [{ productId: 'p1', unitPrice: 10_000, quantity: 2 }],
} as unknown as OrderDocument;

function build(overrides: { claimed?: boolean; program?: object | null } = {}) {
  const loyalty = {
    contextFor: jest.fn().mockResolvedValue({
      program: { tiers: [] },
      account: { id: 'account-1' },
      tierDiscountPercent: 0,
      tierFreeShipping: false,
      availableCashback: 0,
    }),
    accrueOrder: jest.fn().mockResolvedValue({
      points: 170,
      cashback: 850,
      merchandiseNet: 17_000,
      promoted: false,
      tier: { current: null, next: null, progress: 0, missing: {} },
    }),
    reverseOrder: jest.fn().mockResolvedValue({ revoked: 850, restored: 1000 }),
    redeemCashback: jest.fn().mockResolvedValue(null),
  } as unknown as LoyaltyService;

  const programs = {
    getActive: jest
      .fn()
      .mockResolvedValue(
        overrides.program === undefined ? { tiers: [] } : overrides.program,
      ),
    get: jest.fn().mockResolvedValue({ tiers: [] }),
  } as unknown as LoyaltyProgramService;

  const orders = {
    claimLoyaltyAccrual: jest.fn().mockResolvedValue(overrides.claimed ?? true),
    claimLoyaltyReversal: jest.fn().mockResolvedValue(overrides.claimed ?? true),
    releaseLoyaltyAccrual: jest.fn().mockResolvedValue(undefined),
  } as unknown as OrdersRepository;

  const products = {
    findManyByIds: jest
      .fn()
      .mockResolvedValue([{ id: 'p1', category: 'buques' }]),
  } as unknown as ProductsRepository;

  const settings = {
    getSettings: jest.fn().mockResolvedValue({ theme: { brandTone: 'sobrio' } }),
  } as unknown as SettingsService;

  const mail = {
    sendTierReached: jest.fn().mockResolvedValue(undefined),
  } as unknown as MailService;

  const config = {
    get: jest.fn().mockReturnValue('https://loja.test'),
  } as unknown as ConfigService;

  const service = new OrderLoyaltyService(
    loyalty,
    programs,
    orders,
    products,
    settings,
    mail,
    config,
  );
  return { service, loyalty, programs, orders, products, mail };
}

describe('OrderLoyaltyService', () => {
  it('credita usando o líquido do pedido e a categoria de cada item', async () => {
    const { service, loyalty } = build();

    await service.accrue(ORDER);

    expect(loyalty.accrueOrder).toHaveBeenCalledWith({
      accountId: 'account-1',
      orderId: 'order-1',
      items: [{ categoryId: 'buques', amount: 20_000 }],
      discount: 2000,
      cashbackUsed: 1000,
    });
  });

  it('não credita quem perdeu a corrida do claim', async () => {
    const { service, loyalty } = build({ claimed: false });

    await service.accrue(ORDER);

    expect(loyalty.accrueOrder).not.toHaveBeenCalled();
  });

  it('devolve o direito de acumular quando o crédito falha', async () => {
    const { service, loyalty, orders } = build();
    (loyalty.accrueOrder as jest.Mock).mockRejectedValue(new Error('mongo caiu'));

    await expect(service.accrue(ORDER)).rejects.toThrow('mongo caiu');
    expect(orders.releaseLoyaltyAccrual).toHaveBeenCalledWith('order-1');
  });

  it('programa desligado não credita nada', async () => {
    const { service, loyalty, orders } = build({ program: null });

    await service.accrue(ORDER);

    expect(orders.claimLoyaltyAccrual).not.toHaveBeenCalled();
    expect(loyalty.accrueOrder).not.toHaveBeenCalled();
  });

  it('pedido sem e-mail não tem carteira para creditar', async () => {
    const { service, orders } = build();

    await service.accrue({ ...ORDER, customerEmail: null } as OrderDocument);

    expect(orders.claimLoyaltyAccrual).not.toHaveBeenCalled();
  });

  it('avisa a subida de nível uma única vez', async () => {
    const { service, loyalty, mail } = build();
    (loyalty.accrueOrder as jest.Mock).mockResolvedValue({
      points: 10,
      cashback: 10,
      merchandiseNet: 1000,
      promoted: true,
      tier: {
        current: { name: 'Florista VIP', discountPercent: 12, freeShipping: true },
      },
    });

    await service.accrue(ORDER);

    expect(mail.sendTierReached).toHaveBeenCalledTimes(1);
    expect((mail.sendTierReached as jest.Mock).mock.calls[0][1]).toMatchObject({
      tierName: 'Florista VIP',
      benefits: '12% de desconto e frete grátis',
      tone: 'sobrio',
    });
  });

  it('cancelamento estorna o acúmulo e devolve o saldo consumido', async () => {
    const { service, loyalty } = build();

    await service.reverse({ ...ORDER, status: 'cancelado' } as OrderDocument);

    expect(loyalty.reverseOrder).toHaveBeenCalledWith({
      accountId: 'account-1',
      orderId: 'order-1',
      // 20.000 de mercadoria − 2.000 de desconto − 1.000 pagos com saldo.
      merchandiseNet: 17_000,
    });
  });

  it('estorno repetido não devolve saldo duas vezes', async () => {
    const { service, loyalty } = build({ claimed: false });

    await service.reverse({ ...ORDER, status: 'cancelado' } as OrderDocument);

    expect(loyalty.reverseOrder).not.toHaveBeenCalled();
  });

  it('roteia a mudança de status para o efeito certo', async () => {
    const { service, loyalty } = build();

    await service.applyStatusChange({ ...ORDER, status: 'em_entrega' } as OrderDocument);

    expect(loyalty.accrueOrder).not.toHaveBeenCalled();
    expect(loyalty.reverseOrder).not.toHaveBeenCalled();
  });
});
