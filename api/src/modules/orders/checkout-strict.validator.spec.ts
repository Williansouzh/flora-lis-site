import { BadRequestException, ConflictException } from '@nestjs/common';
import type { AvailabilityService } from '../availability/availability.service';
import { CheckoutStrictValidator } from './checkout-strict.validator';

const VARIANT = 'var_a1b2c3d4e5f60718293a4b5c';
const QUOTE = '507f1f77bcf86cd799439011';

function build() {
  const availability = {
    assertUsable: jest.fn().mockResolvedValue({}),
  } as unknown as AvailabilityService;
  return { validator: new CheckoutStrictValidator(availability), availability };
}

const INPUT = {
  deliveryMethod: 'entrega' as const,
  deliveryDate: '2030-05-12',
  deliveryPromiseId: '507f1f77bcf86cd799439022',
  availabilityQuoteIds: [QUOTE],
  items: [{ variantId: VARIANT, quantity: 2 }],
};

describe('CheckoutStrictValidator', () => {
  it('desligado, não exige nada e não consulta cotação', async () => {
    const { validator, availability } = build();

    await expect(
      validator.assert(false, { ...INPUT, deliveryPromiseId: undefined, availabilityQuoteIds: [] }),
    ).resolves.toBeUndefined();
    expect(availability.assertUsable).not.toHaveBeenCalled();
  });

  it('valida cada item contra a cotação correspondente', async () => {
    const { validator, availability } = build();

    await validator.assert(true, INPUT);

    expect(availability.assertUsable).toHaveBeenCalledWith(QUOTE, {
      variantId: VARIANT,
      quantity: 2,
      targetDate: '2030-05-12',
    });
  });

  it('entrega sem cotação de frete é recusada', async () => {
    const { validator } = build();

    await expect(
      validator.assert(true, { ...INPUT, deliveryPromiseId: undefined }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('retirada não exige cotação de frete, mas exige data', async () => {
    const { validator, availability } = build();

    await validator.assert(true, {
      ...INPUT,
      deliveryMethod: 'retirada',
      deliveryPromiseId: undefined,
    });
    expect(availability.assertUsable).toHaveBeenCalled();

    await expect(
      validator.assert(true, {
        ...INPUT,
        deliveryMethod: 'retirada',
        deliveryPromiseId: undefined,
        deliveryDate: null,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('item com variação exige a cotação daquele índice', async () => {
    const { validator } = build();

    await expect(
      validator.assert(true, { ...INPUT, availabilityQuoteIds: [] }),
    ).rejects.toThrow('item 1');
  });

  it('item sem variação segue pelo caminho legado', async () => {
    const { validator, availability } = build();

    await validator.assert(true, {
      ...INPUT,
      availabilityQuoteIds: [],
      items: [{ variantId: null, quantity: 1 }],
    });

    expect(availability.assertUsable).not.toHaveBeenCalled();
  });

  it('cotação recusada pela disponibilidade propaga o conflito', async () => {
    const { validator, availability } = build();
    (availability.assertUsable as jest.Mock).mockRejectedValue(
      new ConflictException('A cotação expirou.'),
    );

    await expect(validator.assert(true, INPUT)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });
});
