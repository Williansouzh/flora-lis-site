import type { Model } from 'mongoose';
import type { DomainException } from 'src/common/errors/domain.exception';
import type { ErrorCode } from 'src/common/errors/error-codes';
import { PricingService } from '../pricing/pricing.service';
import { CouponsService } from './coupons.service';
import type {
  CouponRedemptionDocument,
} from './schemas/coupon-redemption.schema';
import type { CouponDocument } from './schemas/coupon.schema';

const BASE_COUPON = {
  id: 'coupon-1',
  _id: '507f1f77bcf86cd799439011',
  code: 'FLORES10',
  type: 'percent',
  value: 10,
  minOrder: 0,
  maxUses: null,
  perCustomerLimit: null,
  usedCount: 0,
  expiresAt: null,
  targetEmail: '',
  isActive: true,
} as unknown as CouponDocument;

function build(coupon: CouponDocument | null = BASE_COUPON) {
  const model = {
    findOne: jest.fn().mockReturnValue({
      exec: jest.fn().mockResolvedValue(coupon),
    }),
  } as unknown as Model<CouponDocument>;
  const redemptions = {
    countDocuments: jest.fn().mockResolvedValue(0),
  } as unknown as Model<CouponRedemptionDocument>;
  return {
    service: new CouponsService(model, redemptions, new PricingService()),
    model,
    redemptions,
  };
}

describe('CouponsService pricing contract', () => {
  it('mantém campos legados e devolve adjustment explicável', async () => {
    const result = await build().service.validate(
      'flores10',
      999,
      'ana@example.com',
    );

    expect(result).toMatchObject({
      pricingVersion: 'price-quote/v1',
      discountAmount: 100,
      freeShipping: false,
      adjustments: [{
        source: 'coupon',
        sourceId: 'coupon-1',
        kind: 'percentage_discount',
        target: 'merchandise',
        amount: 100,
      }],
    });
  });

  it('limita cupom fixo ao subtotal e sinaliza frete grátis sem desconto de item', async () => {
    const fixed = build({
      ...BASE_COUPON, type: 'fixed', value: 2_000,
    } as CouponDocument);
    await expect(fixed.service.validate('FLORES10', 1_000)).resolves
      .toMatchObject({ discountAmount: 1_000, freeShipping: false });

    const shipping = build({
      ...BASE_COUPON, type: 'free_shipping', value: 0,
    } as CouponDocument);
    await expect(shipping.service.validate('FLORES10', 1_000)).resolves
      .toMatchObject({
        discountAmount: 0,
        freeShipping: true,
        adjustments: [{ kind: 'free_shipping', target: 'shipping', amount: 0 }],
      });
  });

  /** Captura o código semântico — o campo que É contrato. */
  async function codeOf(promise: Promise<unknown>): Promise<ErrorCode> {
    try {
      await promise;
    } catch (error) {
      return (error as DomainException).code;
    }
    throw new Error('Esperava uma DomainException, mas nada foi lançado.');
  }

  /*
   * Antes da migração, os quatro casos abaixo chegavam ao frontend como o
   * mesmo VALIDATION_ERROR, e só a prosa em português os distinguia. Agora
   * cada um tem código próprio — que é o que permite ao cliente reagir
   * (oferecer outro cupom, pedir e-mail, mostrar o mínimo que falta).
   */
  it('distingue por CÓDIGO subtotal, expirado, esgotado e mínimo não atingido', async () => {
    expect(await codeOf(build().service.validate('FLORES10', Number.NaN)))
      .toBe('COUPON_SUBTOTAL_INVALID');

    expect(await codeOf(build({
      ...BASE_COUPON, expiresAt: new Date('2020-01-01'),
    } as CouponDocument).service.validate('FLORES10', 1_000)))
      .toBe('COUPON_EXPIRED');

    expect(await codeOf(build({
      ...BASE_COUPON, maxUses: 1, usedCount: 1,
    } as CouponDocument).service.validate('FLORES10', 1_000)))
      .toBe('COUPON_EXHAUSTED');

    expect(await codeOf(build({
      ...BASE_COUPON, minOrder: 1_001,
    } as CouponDocument).service.validate('FLORES10', 1_000)))
      .toBe('COUPON_MIN_ORDER_NOT_MET');
  });

  it('manda o mínimo em centavos CRUS, para o cliente formatar na moeda da loja', async () => {
    try {
      await build({
        ...BASE_COUPON, minOrder: 5_000,
      } as CouponDocument).service.validate('FLORES10', 1_000);
      throw new Error('deveria ter lançado');
    } catch (error) {
      expect((error as DomainException).params).toEqual({ minOrderCents: 5_000 });
    }
  });

  /*
   * Propriedade de SEGURANÇA, não de estilo: a mensagem de "cupom de outra
   * pessoa" já era propositalmente idêntica à de cupom inexistente, para não
   * confirmar que o código existe. O código semântico não pode ser mais
   * indiscreto que a prosa — se um dia alguém criar COUPON_NOT_YOURS, este
   * teste quebra, e é para quebrar mesmo.
   */
  it('não distingue por código um cupom de outra pessoa de um inexistente', async () => {
    const inexistente = await codeOf(
      build(null).service.validate('FLORES10', 1_000),
    );
    const deOutraPessoa = await codeOf(
      build({
        ...BASE_COUPON, targetEmail: 'outra@pessoa.com',
      } as CouponDocument).service.validate('FLORES10', 1_000, 'eu@exemplo.com'),
    );

    expect(deOutraPessoa).toBe(inexistente);
    expect(deOutraPessoa).toBe('COUPON_INVALID');
  });

  it('preserva limite por cliente antes de calcular adjustments', async () => {
    const { service, redemptions } = build({
      ...BASE_COUPON, perCustomerLimit: 1,
    } as CouponDocument);
    (redemptions.countDocuments as jest.Mock).mockResolvedValue(1);

    await expect(service.validate('FLORES10', 1_000, 'ANA@example.com'))
      .rejects.toThrow('Você já usou este cupom');
    expect(redemptions.countDocuments).toHaveBeenCalledWith({
      couponId: BASE_COUPON._id,
      email: 'ana@example.com',
    });
  });
});
