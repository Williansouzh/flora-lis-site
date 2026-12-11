import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { getModelToken } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AppModule } from '../app.module';
import { enterTenant, tenantStoreOf } from '../common/tenant-context';
import { Product, ProductDocument } from '../modules/products/schemas/product.schema';
import { Settings, SettingsDocument, StoreTheme } from '../modules/settings/schemas/settings.schema';
import { Tenant, TenantDocument } from '../modules/tenants/schemas/tenant.schema';

/**
 * Onboarding assistido da primeira cliente: VerdeFlora buquês. Roda à mão, nunca
 * no deploy:
 *
 *   node dist/database/seed-onboard-verdeflora.js --confirm
 *
 * A loja já existe (a cliente criou a conta). O script NÃO cria tenant nem login:
 * só aplica identidade visual e um catálogo inicial. Trava de segurança: aborta
 * sem tocar em nada se a loja já tiver produtos ou logo, para nunca sobrescrever
 * o que a cliente fez. Preços e fotos são provisórios, para ela ajustar no painel.
 */
const SLUG = 'verdeflora-buques';
const ASSETS = '/demos/verdeflora';
const IMG = '/images/products';

// Verde-musgo (texto branco 7,6:1), rosa-antigo de acento e fundo creme.
const theme: Partial<StoreTheme> = {
  primaryColor: '#2f5d3a', accentColor: '#c27b8f', backgroundColor: '#f5f2ea',
  logoUrl: ASSETS + '/logo.svg', faviconUrl: ASSETS + '/logo.svg',
  tagline: 'Buquês e presentes com flores frescas',
  heroEyebrow: 'Floricultura',
  heroTitle: 'Buquês feitos à mão, entregues com carinho',
  heroSubtitle: 'Flores frescas escolhidas todos os dias para casamentos, presentes e momentos do dia a dia.',
  heroImage: IMG + '/buque-primavera.png', heroCtaLabel: 'Ver os buquês',
  manifestoText: 'Cada buquê da VerdeFlora é montado à mão, com flores frescas e atenção a cada detalhe, para chegar do jeito que você imaginou.',
  announcementText: 'Entrega no mesmo dia nos pedidos feitos até as 14h',
};

const products: Partial<Product>[] = [
  { slug: 'buque-primavera-de-tulipas', name: 'Buquê Primavera de Tulipas', shortDescription: 'Tulipas coloridas com flores do campo.', description: 'Tulipas em rosa, amarelo e laranja, com mosquitinho e flores azuis do campo. Alegre e delicado, para presentear em qualquer dia.', category: 'buques', price: 18900, cost: 9500, discountPrice: null, images: [IMG + '/buque-primavera.png'], stock: 10, isActive: true, isFeatured: true },
  { slug: 'buque-jardim-de-lirios', name: 'Buquê Jardim de Lírios', shortDescription: 'Lírios brancos em papel creme com laço.', description: 'Lírios brancos perfumados com folhagem fina, embalados em papel creme e laço de cetim. Elegante para presentes e homenagens.', category: 'buques', price: 22900, cost: 11800, discountPrice: null, images: [IMG + '/jardim-de-lis.png'], stock: 8, isActive: true, isFeatured: true },
  { slug: 'buque-paixao-vermelha', name: 'Buquê Paixão Vermelha', shortDescription: 'Rosas vermelhas selecionadas.', description: 'Rosas vermelhas de caule longo, selecionadas uma a uma e embaladas com folhagem. O clássico do romance.', category: 'romance', price: 24900, cost: 13000, discountPrice: null, images: [IMG + '/paixao-vermelha.png'], stock: 10, isActive: true, isFeatured: true },
  { slug: 'buque-romance-eterno', name: 'Buquê Romance Eterno', shortDescription: 'Rosas em tons suaves com folhagem.', description: 'Rosas em tons suaves de rosa e creme, com folhagem delicada, para declarar carinho com leveza.', category: 'romance', price: 21900, cost: 11200, discountPrice: 19900, images: [IMG + '/romance-eterno.png'], stock: 8, isActive: true, isFeatured: false },
  { slug: 'caixa-encanto', name: 'Caixa Encanto', shortDescription: 'Flores em caixa presente.', description: 'Flores frescas dispostas em uma caixa presente, prontas para entregar sem vaso. Um mimo que chega pronto.', category: 'presentes', price: 17900, cost: 9000, discountPrice: null, images: [IMG + '/caixa-encanto.png'], stock: 10, isActive: true, isFeatured: false },
  { slug: 'arranjo-aurora', name: 'Arranjo Aurora', shortDescription: 'Arranjo de mesa em tons claros.', description: 'Arranjo para mesa ou aparador, em tons claros e folhagens, com cartão de mensagem incluso.', category: 'presentes', price: 15900, cost: 8100, discountPrice: null, images: [IMG + '/arranjo-aurora.png'], stock: 10, isActive: true, isFeatured: false },
  { slug: 'mini-suculentas', name: 'Mini Suculentas', shortDescription: 'Trio de suculentas em vasinhos.', description: 'Trio de mini suculentas em vasinhos, fáceis de cuidar. Ótimo para lembrancinhas e para quem esquece de regar.', category: 'presentes', price: 6900, cost: 3200, discountPrice: null, images: [IMG + '/mini-suculentas.png'], stock: 20, isActive: true, isFeatured: false },
];

async function run() {
  const logger = new Logger('OnboardVerdeflora');
  if (!process.argv.includes('--confirm')) {
    logger.log('Nada feito: passe --confirm para aplicar identidade e catálogo inicial na loja "' + SLUG + '".');
    return;
  }
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['log', 'error', 'warn'] });
  try {
    const tenantModel = app.get<Model<TenantDocument>>(getModelToken(Tenant.name));
    const settingsModel = app.get<Model<SettingsDocument>>(getModelToken(Settings.name));
    const productModel = app.get<Model<ProductDocument>>(getModelToken(Product.name));

    const tenant = await tenantModel.findOne({ slug: SLUG });
    if (!tenant) throw new Error('A loja "' + SLUG + '" não existe — nada feito.');
    enterTenant(tenantStoreOf(tenant));

    if ((await productModel.countDocuments({})) > 0) throw new Error('A loja já tem produtos — abortado sem tocar em nada.');
    const current = await settingsModel.findOne({});
    if (current?.theme?.logoUrl) throw new Error('A loja já tem logo — abortado sem tocar em nada.');

    // Chaves pontuadas: muda só o que listamos e preserva o resto do tema.
    const $set = Object.fromEntries(Object.entries(theme).map(([k, v]) => ['theme.' + k, v]));
    await settingsModel.findOneAndUpdate({}, { $set }, { upsert: true, new: true, setDefaultsOnInsert: true });
    // Um a um, do último para o primeiro: a vitrine ordena por createdAt desc.
    for (const product of [...products].reverse()) await productModel.create(product);
    logger.log('VerdeFlora (' + SLUG + '): tema aplicado e ' + products.length + ' produtos criados.');
  } catch (err) {
    logger.error('Falha no onboarding da VerdeFlora', err as Error);
    process.exitCode = 1;
  } finally { await app.close(); }
}

void run();
