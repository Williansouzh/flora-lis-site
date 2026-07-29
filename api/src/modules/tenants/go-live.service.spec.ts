import { GoLiveService } from './go-live.service';
import type { ProductsRepository } from '../products/products.repository';
import type { SettingsService } from '../settings/settings.service';
import type { TenantDocument } from './schemas/tenant.schema';

type SettingsShape = {
  pixKey: string;
  paymentGateway: string;
  mercadoPagoAccessToken: string;
  whatsappNumber: string;
};

const makeSettings = (over: Partial<SettingsShape> = {}): SettingsShape => ({
  pixKey: '',
  paymentGateway: 'none',
  mercadoPagoAccessToken: '',
  whatsappNumber: '',
  ...over,
});

const makeTenant = (over: Partial<TenantDocument> = {}): TenantDocument =>
  ({
    onboardingCompleted: true,
    isLive: false,
    goLiveAt: null,
    ...over,
  }) as unknown as TenantDocument;

function build(activeProducts: number, settings: SettingsShape): GoLiveService {
  const products = {
    countActive: jest.fn().mockResolvedValue(activeProducts),
  } as unknown as ProductsRepository;
  const settingsService = {
    getSettings: jest.fn().mockResolvedValue(settings),
  } as unknown as SettingsService;
  return new GoLiveService(products, settingsService);
}

const itemDone = (
  status: Awaited<ReturnType<GoLiveService['status']>>,
  key: string,
) => status.items.find((item) => item.key === key)?.done;

describe('GoLiveService', () => {
  it('não fica pronta sem produto nem forma de recebimento', async () => {
    const status = await build(0, makeSettings()).status(makeTenant());
    expect(status.ready).toBe(false);
    expect(itemDone(status, 'product')).toBe(false);
    expect(itemDone(status, 'payment')).toBe(false);
  });

  it('fica pronta com produto ativo + Pix (WhatsApp é opcional)', async () => {
    const status = await build(2, makeSettings({ pixKey: 'loja@pix.com' })).status(
      makeTenant(),
    );
    expect(status.ready).toBe(true);
    // WhatsApp é recomendado, não bloqueante — pode faltar e ainda publicar.
    expect(itemDone(status, 'contact')).toBe(false);
  });

  it('gateway só conta como pagamento quando há token', async () => {
    const semToken = await build(
      1,
      makeSettings({ paymentGateway: 'mercadopago' }),
    ).status(makeTenant());
    expect(itemDone(semToken, 'payment')).toBe(false);

    const comToken = await build(
      1,
      makeSettings({ paymentGateway: 'mercadopago', mercadoPagoAccessToken: 'TK' }),
    ).status(makeTenant());
    expect(itemDone(comToken, 'payment')).toBe(true);
  });

  it('sem onboarding concluído não libera a publicação', async () => {
    const status = await build(3, makeSettings({ pixKey: 'x' })).status(
      makeTenant({ onboardingCompleted: false }),
    );
    expect(itemDone(status, 'identity')).toBe(false);
    expect(status.ready).toBe(false);
  });

  it('reflete o estado publicado da loja', async () => {
    const now = new Date();
    const status = await build(1, makeSettings({ pixKey: 'x' })).status(
      makeTenant({ isLive: true, goLiveAt: now } as Partial<TenantDocument>),
    );
    expect(status.live).toBe(true);
    expect(status.goLiveAt).toBe(now.toISOString());
  });
});
