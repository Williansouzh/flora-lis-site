import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { getConnectionToken, getModelToken } from '@nestjs/mongoose';
import * as bcrypt from 'bcryptjs';
import { Collection, Connection, Model } from 'mongoose';
import { AppModule } from '../app.module';
import { enterTenant, tenantStoreOf } from '../common/tenant-context';
import { Product, ProductDocument } from '../modules/products/schemas/product.schema';
import { HomeSection, Settings, SettingsDocument, StoreTheme } from '../modules/settings/schemas/settings.schema';
import { Tenant, TenantDocument } from '../modules/tenants/schemas/tenant.schema';
import { AdminUser, AdminUserDocument } from '../modules/users/schemas/admin-user.schema';

/**
 * Loja de demonstração para a proposta comercial ao Grupo Digna
 * (digna.{PLATFORM_DOMAIN}). Roda à mão, nunca no deploy:
 *
 *   node dist/database/seed-demo-digna.js --confirm
 *
 * Opcional: DEMO_ADMIN_EMAIL + DEMO_ADMIN_PASSWORD (>= 12) criam um login
 * `master` da loja para mostrar o painel. Re-executar atualiza tema e produtos;
 * a trava abaixo impede sobrescrever um tenant `digna` que não nasceu daqui.
 * Para remover: `--remove`.
 */
const SLUG = 'digna';
const MARKER = 'demo-grupo-digna';
const ASSETS = '/demos/grupo-digna';
interface SeedMarker { _id: string; seededAt: Date }

const SECTIONS: HomeSection['key'][] = ['hero', 'featured', 'manifesto', 'process', 'cta'];
const ALL: HomeSection['key'][] = ['hero', 'dailyPick', 'manifesto', 'collections', 'stats', 'featured', 'process', 'stories', 'events', 'testimonials', 'cta'];
const homeSections: HomeSection[] = [
  ...SECTIONS.map((key) => ({ key, enabled: true })),
  ...ALL.filter((key) => !SECTIONS.includes(key)).map((key) => ({ key, enabled: false })),
];

// Cores da marca (logo): azul #1994d2 e verde #c1d13c. O azul do botão é um
// tom abaixo (#1478b3) para texto branco passar no contraste AA (4,8:1).
const theme: Partial<StoreTheme> = {
  primaryColor: '#1478b3', accentColor: '#c1d13c', backgroundColor: '#f5f9fc',
  logoUrl: ASSETS + '/logo.svg', faviconUrl: ASSETS + '/logo.svg',
  fontPreset: 'classico', cornerStyle: 'suave', heroStyle: 'imersivo', heroSecondaryCta: 'off', heroHeight: 'cheio', heroOverlay: 'medio',
  productGridColumns: '3', headerLogoPosition: 'center', headerStyle: 'solid', productCardStyle: 'border', contentDensity: 'airy',
  productImageRatio: 'square', stickyHeader: 'on', cardHover: 'zoom',
  tagline: 'Uma empresa do Grupo Digna',
  heroEyebrow: 'Digna ao seu lado',
  heroTitle: 'Homenagens que celebram uma vida',
  heroSubtitle: 'Coroas, arranjos e buquês montados com carinho e entregues com pontualidade nas capelas e complexos funerários Digna.',
  heroImage: '/images/showcase/funeral-hero.png', heroCtaLabel: 'Escolher uma homenagem',
  manifestoText: 'Cuidar de pessoas e celebrar a vida. Em cada homenagem, cuidamos do gesto para que a família possa cuidar do essencial.',
  ctaTitle: 'Atendimento humano, 24 horas',
  ctaSubtitle: 'Nossa equipe ajuda a escolher a homenagem certa e combina a entrega com a capela.',
  announcementText: 'Loja de demonstração Floruna · preparada para o Grupo Digna',
  footerHours: 'Atendimento 24 horas, todos os dias',
  footerAddress: 'Campina Grande, PB',
  instagramUrl: 'https://www.instagram.com/planodigna/',
};

const products: Partial<Product>[] = [
  { slug: 'coroa-digna-classica', name: 'Coroa Digna Clássica', shortDescription: 'Rosas brancas, gladíolos amarelos e solidago.', description: 'A coroa tradicional Digna: rosas brancas e gladíolos sobre folhagem de palmeira, com faixa de homenagem inclusa.', category: 'eventos', price: 34900, cost: 18200, discountPrice: null, images: [ASSETS + '/coroa-digna.jpg'], stock: 20, isActive: true, isFeatured: true },
  { slug: 'coroa-serenidade', name: 'Coroa Serenidade', shortDescription: 'Lírios e rosas brancas com eucalipto.', description: 'Coroa clara e delicada, em tons de branco e verde, para transmitir paz à família.', category: 'eventos', price: 42900, cost: 22600, discountPrice: null, images: ['/images/showcase/funeral-product.png'], stock: 12, isActive: true, isFeatured: true },
  { slug: 'coroa-paz-eterna', name: 'Coroa Paz Eterna', shortDescription: 'Coroa especial em cavalete, com lírios e crisântemos.', description: 'Composição de grande porte, entregue montada em cavalete, com faixa personalizada.', category: 'eventos', price: 49900, cost: 26700, discountPrice: 45900, images: ['/images/products/coroa-serena.png'], stock: 8, isActive: true, isFeatured: true },
  { slug: 'arranjo-condolencias', name: 'Arranjo Condolências', shortDescription: 'Arranjo de mesa em branco e verde com cartão.', description: 'Homenagem discreta para capelas e salas de velório, acompanhada de cartão com mensagem.', category: 'eventos', price: 26900, cost: 14100, discountPrice: null, images: ['/images/showcase/funeral-arranjo.webp'], stock: 15, isActive: true, isFeatured: false },
  { slug: 'buque-lirios-da-saudade', name: 'Buquê Lírios da Saudade', shortDescription: 'Lírios brancos em embalagem sóbria.', description: 'Buquê para levar à cerimônia ou enviar à família com uma mensagem de afeto.', category: 'buques', price: 19900, cost: 10300, discountPrice: null, images: ['/images/products/jardim-de-lis.png'], stock: 18, isActive: true, isFeatured: false },
  { slug: 'arranjo-carinho-a-familia', name: 'Arranjo Carinho à Família', shortDescription: 'Rosas suaves em vaso de cerâmica.', description: 'Um gesto de cuidado para os dias que seguem a despedida, entregue na casa da família.', category: 'presentes', price: 17900, cost: 9400, discountPrice: null, images: ['/images/products/arranjo-aurora.png'], stock: 14, isActive: true, isFeatured: false },
];

async function run() {
  const logger = new Logger('DemoDigna');
  const remove = process.argv.includes('--remove');
  if (!process.argv.includes('--confirm') && !remove) {
    logger.log('Nada feito: passe --confirm para criar/atualizar a loja demo "' + SLUG + '" (ou --remove para apagá-la).');
    return;
  }
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['log', 'error', 'warn'] });
  try {
    const markers = app.get<Connection>(getConnectionToken()).collection('seed_markers') as unknown as Collection<SeedMarker>;
    const tenantModel = app.get<Model<TenantDocument>>(getModelToken(Tenant.name));
    const settingsModel = app.get<Model<SettingsDocument>>(getModelToken(Settings.name));
    const productModel = app.get<Model<ProductDocument>>(getModelToken(Product.name));
    const adminModel = app.get<Model<AdminUserDocument>>(getModelToken(AdminUser.name));

    const existing = await tenantModel.findOne({ slug: SLUG });
    const ours = Boolean(await markers.findOne({ _id: MARKER }));
    if (existing && !ours) throw new Error('Já existe um tenant "' + SLUG + '" que não foi criado por este script — abortado sem tocar em nada.');

    if (remove) {
      if (!existing) { logger.log('Loja demo não existe — nada a remover.'); return; }
      enterTenant(tenantStoreOf(existing));
      await productModel.deleteMany({});
      await settingsModel.deleteMany({});
      await adminModel.deleteMany({});
      await tenantModel.deleteOne({ _id: existing._id });
      await markers.deleteOne({ _id: MARKER });
      logger.log('Loja demo "' + SLUG + '" removida.');
      return;
    }

    const tenant = await tenantModel.findOneAndUpdate(
      { slug: SLUG },
      {
        $set: { name: 'Digna Flores', profile: { personality: 'sofisticada', occasions: ['funeral', 'homenagem', 'condolencias'], goal: 'homenagear', region: 'Campina Grande, PB' } },
        $setOnInsert: { slug: SLUG, plan: 'pro', status: 'active', onboardingCompleted: true, goLiveAt: new Date() },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    await markers.updateOne({ _id: MARKER }, { $set: { seededAt: new Date() } }, { upsert: true });
    enterTenant(tenantStoreOf(tenant));
    await settingsModel.findOneAndUpdate({}, { $set: { theme, homeSections } }, { upsert: true, new: true, setDefaultsOnInsert: true });
    await productModel.deleteMany({});
    // Um a um, do último para o primeiro: a vitrine ordena por createdAt desc,
    // então o primeiro da lista (a coroa Digna) abre os destaques.
    for (const product of [...products].reverse()) await productModel.create(product);
    logger.log('Digna Flores (' + SLUG + '): ' + products.length + ' produtos.');

    const email = process.env.DEMO_ADMIN_EMAIL?.trim().toLowerCase();
    const password = process.env.DEMO_ADMIN_PASSWORD ?? '';
    if (email) {
      if (password.length < 12) throw new Error('DEMO_ADMIN_PASSWORD precisa de ao menos 12 caracteres.');
      const passwordHash = await bcrypt.hash(password, 10);
      await adminModel.findOneAndUpdate({ email }, { $set: { name: 'Equipe Digna', passwordHash, role: 'master' } }, { upsert: true, setDefaultsOnInsert: true });
      logger.log('Login do painel: ' + email);
    }
  } catch (err) {
    logger.error('Falha na loja demo Digna', err as Error);
    process.exitCode = 1;
  } finally { await app.close(); }
}

void run();
