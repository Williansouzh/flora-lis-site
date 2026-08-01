import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { getConnectionToken, getModelToken } from '@nestjs/mongoose';
import { Collection, Connection, Model } from 'mongoose';
import { AppModule } from '../app.module';
import { enterTenant, tenantStoreOf } from '../common/tenant-context';
import {
  Campaign,
  CampaignDocument,
} from '../modules/campaigns/schemas/campaign.schema';
import { Product, ProductDocument } from '../modules/products/schemas/product.schema';
import {
  HomeSection,
  Settings,
  SettingsDocument,
  StoreTheme,
} from '../modules/settings/schemas/settings.schema';
import { Tenant, TenantDocument } from '../modules/tenants/schemas/tenant.schema';
import { extraProductSeeds, productSeeds } from './seed-data';

/**
 * Marcador de execução ÚNICA. O deploy chama este seed sempre, mas ele só
 * escreve dados na primeira vez: se o marcador existir, pula. Para re-semear
 * (ex.: mudou o conjunto de lojas → bump para `showcase-v2`), troque o valor OU
 * remova o documento de `seed_markers`.
 */
const SHOWCASE_MARKER = 'showcase-v1';

interface SeedMarker {
  _id: string;
  seededAt: Date;
}

/**
 * Seed da VITRINE DE DEMONSTRAÇÃO: cinco lojas deliberadamente diferentes umas
 * das outras, uma para cada template.
 *
 * Serve para responder na prática à pergunta "o SaaS entrega lojas com cara
 * própria ou todo mundo sai igual?" — cada loja combina paleta, par de fontes,
 * cantos, estilo de banner, densidade de grade, cabeçalho, acabamento de card,
 * ordem de seções e textos distintos.
 *
 * Uso: `pnpm --filter flora-lis-api seed:showcase` (ver RUNBOOK).
 */

/** Fotos de hero: placeholders SVG on-brand, SUBSTITUÍVEIS por .jpg reais. */
const heroImage = (slug: string) => `/templates/${slug}/hero.svg`;

interface ShowcaseStore {
  slug: string;
  name: string;
  /** Uma linha do porquê desta loja existir no showcase (log e RUNBOOK). */
  pitch: string;
  theme: Partial<StoreTheme>;
  homeSections: HomeSection[];
  campaign: {
    name: string;
    slug: string;
    collectionTitle: string;
    announcementText: string;
    accentColor: string;
    /** Dias a partir de hoje em que a janela abre e fecha. */
    startsInDays: number;
    endsInDays: number;
  };
  /** Quantos produtos do catálogo base entram (variar muda a cara da grade). */
  productCount: number;
  /** Índices (dentro do recorte acima) marcados como destaque. */
  featuredCount: number;
}

/** Monta a lista de seções: as citadas ligadas e na ordem, o resto desligado. */
function sections(...enabled: HomeSection['key'][]): HomeSection[] {
  const all: HomeSection['key'][] = [
    'hero',
    'dailyPick',
    'manifesto',
    'collections',
    'stats',
    'featured',
    'process',
    'stories',
    'events',
    'testimonials',
    'cta',
  ];
  const on = new Set<string>(enabled);
  return [
    ...enabled.map((key) => ({ key, enabled: true })),
    ...all.filter((key) => !on.has(key)).map((key) => ({ key, enabled: false })),
  ];
}

/*
 * Nota sobre "dark romantic" (Rosa & Espinho): o tom sombrio vem da PALETA e do
 * banner imersivo, não de um fundo preto. O `--texto` do design system não é
 * derivado do tema, então inverter o fundo deixaria texto quase preto sobre
 * superfície escura. Enquanto não houver um modo escuro de verdade, escurecer o
 * fundo aqui só produziria uma loja ilegível.
 */
const STORES: ShowcaseStore[] = [
  {
    slug: 'rosa-espinho',
    name: 'Rosa & Espinho',
    pitch: 'Romântica sombria — vinho profundo sobre blush, banner imersivo.',
    theme: {
      primaryColor: '#4a1220',
      accentColor: '#d98fa3',
      backgroundColor: '#f7eef0',
      fontPreset: 'elegante',
      cornerStyle: 'romantico',
      heroStyle: 'imersivo',
      productGridColumns: '2',
      headerLogoPosition: 'center',
      headerStyle: 'transparent',
      productCardStyle: 'shadow',
      contentDensity: 'compact',
      tagline: 'Floricultura de autor',
      heroTitle: 'Beleza que também tem espinhos',
      heroSubtitle:
        'Arranjos densos, dramáticos e honestos — para quem prefere intensidade a delicadeza.',
      heroImage: heroImage('rosa-espinho'),
      manifestoText:
        'Flor bonita não é flor fácil. Trabalhamos com o que tem caráter: rosas escuras, folhagens ásperas, silêncio.',
      ctaTitle: 'Diga o que não cabe em palavras',
      ctaSubtitle: 'Conte a ocasião e montamos um arranjo à altura dela.',
      announcementText: 'Entrega noturna em toda a zona sul 🌹',
      footerHours: 'Ter a Sáb: 11h às 20h',
      footerAddress: 'Rua Harmonia, 480 — Vila Madalena, São Paulo/SP',
    },
    homeSections: sections(
      'hero',
      'manifesto',
      'featured',
      'stories',
      'testimonials',
      'cta',
    ),
    campaign: {
      name: 'Dia dos Namorados',
      slug: 'dia-dos-namorados',
      collectionTitle: 'Seleção Namorados',
      announcementText: 'Namorados: encomendas até dia 10 💋',
      accentColor: '#c2415c',
      startsInDays: 20,
      endsInDays: 34,
    },
    productCount: 6,
    featuredCount: 4,
  },
  {
    slug: 'verde-vivo',
    name: 'Verde Vivo',
    pitch: 'Tropical — verde-água com laranja, banner invertido, grade densa.',
    theme: {
      primaryColor: '#0f6b60',
      accentColor: '#e8722c',
      backgroundColor: '#f2f8f4',
      fontPreset: 'moderno',
      cornerStyle: 'suave',
      heroStyle: 'padrao_invertido',
      productGridColumns: '4',
      headerLogoPosition: 'left',
      headerStyle: 'solid',
      productCardStyle: 'clean',
      contentDensity: 'compact',
      tagline: 'Plantas & flores tropicais',
      heroTitle: 'A sua casa merece mais verde',
      heroSubtitle:
        'Plantas de interior, folhagens e arranjos tropicais com entrega no mesmo dia.',
      heroImage: heroImage('verde-vivo'),
      manifestoText:
        'Planta não é enfeite: é bicho vivo. Entregamos com instruções de rega e trocamos se não vingar.',
      ctaTitle: 'Comece pelo vaso da sala',
      ctaSubtitle: 'Escolha o porte, a luz do ambiente e a gente indica a espécie.',
      announcementText: 'Frete grátis acima de R$ 120 em toda a capital 🌿',
      footerHours: 'Seg a Sáb: 9h às 19h',
      footerAddress: 'Av. Sumaré, 1120 — Perdizes, São Paulo/SP',
    },
    homeSections: sections(
      'hero',
      'collections',
      'featured',
      'process',
      'stats',
      'dailyPick',
      'cta',
    ),
    campaign: {
      name: 'Semana da Planta',
      slug: 'semana-da-planta',
      collectionTitle: 'Destaques da Semana da Planta',
      announcementText: 'Semana da Planta: 20% em folhagens 🍃',
      accentColor: '#2f9e44',
      startsInDays: 12,
      endsInDays: 19,
    },
    productCount: 12,
    featuredCount: 4,
  },
  {
    slug: 'atelier-floral',
    name: 'Atelier Floral',
    pitch: 'Editorial P&B com dourado — banner minimal, cards editoriais.',
    theme: {
      primaryColor: '#171717',
      accentColor: '#c2a24a',
      backgroundColor: '#f5f4f1',
      fontPreset: 'romantico',
      cornerStyle: 'reto',
      heroStyle: 'minimal',
      productGridColumns: '3',
      headerLogoPosition: 'center',
      headerStyle: 'transparent',
      productCardStyle: 'editorial',
      contentDensity: 'airy',
      tagline: 'Atelier de composição floral',
      heroTitle: 'Composição floral como ofício',
      heroSubtitle:
        'Peças autorais, produção limitada e curadoria de espécies a cada estação.',
      heroImage: heroImage('atelier-floral'),
      manifestoText:
        'Trabalhamos por encomenda e em série curta. O que sai do atelier tem assinatura e data.',
      ctaTitle: 'Encomende uma peça autoral',
      ctaSubtitle: 'Conversamos sobre a ocasião, o espaço e a paleta antes de montar.',
      announcementText: 'Agenda de encomendas aberta para o próximo mês.',
      footerHours: 'Qua a Sex: 12h às 19h · Sáb: 10h às 15h',
      footerAddress: 'Rua Fidalga, 220 — Vila Madalena, São Paulo/SP',
    },
    homeSections: sections(
      'hero',
      'manifesto',
      'process',
      'featured',
      'stories',
      'events',
      'cta',
    ),
    campaign: {
      name: 'Série de Inverno',
      slug: 'serie-de-inverno',
      collectionTitle: 'Série de Inverno — peças numeradas',
      announcementText: 'Série de Inverno: 20 peças numeradas.',
      accentColor: '#8a7a4a',
      startsInDays: 30,
      endsInDays: 60,
    },
    productCount: 9,
    featuredCount: 3,
  },
  {
    slug: 'flor-do-campo',
    name: 'Flor do Campo',
    pitch: 'Rústica — terracota e off-white, banner lateral duplo, moldura fina.',
    theme: {
      primaryColor: '#9c4a2a',
      accentColor: '#7d8b5a',
      backgroundColor: '#faf5ec',
      fontPreset: 'classico',
      cornerStyle: 'suave',
      heroStyle: 'lateral_duplo',
      productGridColumns: '3',
      headerLogoPosition: 'left',
      headerStyle: 'solid',
      productCardStyle: 'border',
      contentDensity: 'balanced',
      tagline: 'Do campo para a sua mesa',
      heroTitle: 'Flores simples, colhidas perto',
      heroSubtitle:
        'Buquês de campo montados com o que a estação dá — sem estufa e sem importação.',
      heroImage: heroImage('flor-do-campo'),
      manifestoText:
        'Compramos de pequenos produtores num raio de 200 km. O buquê muda conforme a semana, e isso é proposital.',
      ctaTitle: 'Leve o campo para casa',
      ctaSubtitle: 'Assine o buquê da semana e receba sempre o que está no ponto.',
      announcementText: 'Buquê da semana: colhido na terça, entregue na quarta 🌾',
      footerHours: 'Seg a Sex: 8h às 18h · Sáb: 8h às 13h',
      footerAddress: 'Estrada do Campo Limpo, 3400 — São Paulo/SP',
    },
    homeSections: sections(
      'hero',
      'collections',
      'manifesto',
      'featured',
      'testimonials',
      'stats',
      'cta',
    ),
    campaign: {
      name: 'Colheita de Primavera',
      slug: 'colheita-de-primavera',
      collectionTitle: 'Colheita de Primavera',
      announcementText: 'Primavera: buquês de campo com 15% 🌼',
      accentColor: '#c98a2b',
      startsInDays: 45,
      endsInDays: 75,
    },
    productCount: 9,
    featuredCount: 3,
  },
  {
    slug: 'orquidario-real',
    name: 'Orquidário Real',
    pitch: 'Luxo — roxo profundo e champagne, banner clássico, grade de 2.',
    theme: {
      primaryColor: '#3d1f5c',
      accentColor: '#d8c39a',
      backgroundColor: '#f6f2f7',
      fontPreset: 'elegante',
      cornerStyle: 'reto',
      heroStyle: 'padrao',
      productGridColumns: '2',
      headerLogoPosition: 'center',
      headerStyle: 'solid',
      productCardStyle: 'shadow',
      contentDensity: 'airy',
      tagline: 'Orquídeas raras & presentes',
      heroTitle: 'Orquídeas para quem já tem tudo',
      heroSubtitle:
        'Espécies raras, vasos de cerâmica assinados e entrega com hora marcada.',
      heroImage: heroImage('orquidario-real'),
      manifestoText:
        'Cada orquídea sai daqui com procedência, ficha da espécie e um ano de acompanhamento.',
      ctaTitle: 'Presenteie com uma raridade',
      ctaSubtitle: 'Consultoria de escolha e entrega em horário combinado.',
      announcementText: 'Entrega com hora marcada em toda a Grande São Paulo.',
      footerHours: 'Seg a Sáb: 10h às 19h',
      footerAddress: 'Rua Oscar Freire, 900 — Jardins, São Paulo/SP',
    },
    homeSections: sections(
      'hero',
      'featured',
      'manifesto',
      'stories',
      'testimonials',
      'events',
      'cta',
    ),
    campaign: {
      name: 'Coleção Assinada',
      slug: 'colecao-assinada',
      collectionTitle: 'Coleção Assinada',
      announcementText: 'Coleção Assinada: 12 vasos numerados.',
      accentColor: '#a88b52',
      startsInDays: 25,
      endsInDays: 55,
    },
    productCount: 6,
    featuredCount: 2,
  },
];

const CATALOG = [...productSeeds, ...extraProductSeeds];

function inDays(days: number): Date {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d;
}

/**
 * Catálogo da loja: um recorte do catálogo base, deslocado por loja para que
 * duas vitrines vizinhas não abram com exatamente os mesmos produtos.
 */
function catalogFor(store: ShowcaseStore, offset: number): Partial<Product>[] {
  const slice = Array.from({ length: store.productCount }, (_, i) => {
    const source = CATALOG[(offset + i) % CATALOG.length];
    return { ...source, isFeatured: i < store.featuredCount, isActive: true };
  });
  return slice;
}

async function seedShowcase() {
  const logger = new Logger('SeedShowcase');

  /*
   * Gate explícito de opt-in. O deploy invoca este passo incondicionalmente
   * (como as migrações), então ele precisa se autopular onde não foi habilitado
   * — evita criar lojas de demonstração num ambiente que não as quer. Este seed
   * é SEGURO em produção (só toca os 5 slugs do showcase, aborta se colidirem
   * com a loja padrão), por isso um flag simples substitui o bloqueio geral de
   * seed em prod.
   */
  if (process.env.SEED_SHOWCASE !== 'true') {
    logger.log('SEED_SHOWCASE != "true" — showcase não será semeado (pulando).');
    return;
  }

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['log', 'error', 'warn'],
  });

  try {
    const config = app.get(ConfigService);

    // Coleção NÃO escopada por tenant: é um marcador de plataforma.
    const markers = app
      .get<Connection>(getConnectionToken())
      .collection('seed_markers') as unknown as Collection<SeedMarker>;
    if (await markers.findOne({ _id: SHOWCASE_MARKER })) {
      logger.log(
        `Showcase já semeado (marcador "${SHOWCASE_MARKER}" presente) — pulando.`,
      );
      return;
    }
    const tenantModel = app.get<Model<TenantDocument>>(getModelToken(Tenant.name));
    const settingsModel = app.get<Model<SettingsDocument>>(
      getModelToken(Settings.name),
    );
    const productModel = app.get<Model<ProductDocument>>(
      getModelToken(Product.name),
    );
    const campaignModel = app.get<Model<CampaignDocument>>(
      getModelToken(Campaign.name),
    );

    /*
     * Trava de segurança independente do guard de produção: este seed APAGA
     * produtos e campanhas das lojas que toca. Se alguém renomear a loja
     * principal para um dos slugs do showcase, o catálogo real dela seria
     * varrido — melhor abortar do que descobrir depois.
     */
    const defaultSlug = config.get<string>('defaultTenantSlug') ?? 'flora-lis';
    if (STORES.some((s) => s.slug === defaultSlug)) {
      throw new Error(
        `O slug "${defaultSlug}" é o da loja padrão e também está no showcase. ` +
          'Renomeie um dos dois antes de rodar este seed.',
      );
    }

    for (const [index, store] of STORES.entries()) {
      const tenant = await tenantModel.findOneAndUpdate(
        { slug: store.slug },
        {
          $setOnInsert: {
            name: store.name,
            slug: store.slug,
            plan: 'pro',
            status: 'active',
            onboardingCompleted: true,
            // Lojas-vitrine já nascem publicadas para aparecerem na demo.
            goLiveAt: new Date(),
          },
        },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      );

      // A partir daqui TODA query é escopada nesta loja pelo plugin de tenant.
      enterTenant(tenantStoreOf(tenant));

      await settingsModel.findOneAndUpdate(
        {},
        { $set: { theme: store.theme, homeSections: store.homeSections } },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      );

      await productModel.deleteMany({});
      const products = await productModel.insertMany(
        catalogFor(store, index * 5),
      );

      await campaignModel.deleteMany({});
      await campaignModel.create({
        name: store.campaign.name,
        slug: store.campaign.slug,
        /*
         * Publicada, porém AGENDADA: a janela abre no futuro. Uma campanha
         * ativa veste o hero e a faixa da home — o que esconderia justamente o
         * template desta loja, que é o objeto da demonstração. Para ver a
         * campanha no ar, adiante `startsAt` no painel.
         */
        published: true,
        startsAt: inDays(store.campaign.startsInDays),
        endsAt: inDays(store.campaign.endsInDays),
        heroTitle: `${store.campaign.name} na ${store.name}`,
        heroSubtitle: 'Seleção limitada, enquanto durar a temporada.',
        heroImage: heroImage(store.slug),
        ctaLabel: 'Ver a seleção',
        accentColor: store.campaign.accentColor,
        announcementText: store.campaign.announcementText,
        showCountdown: true,
        collectionTitle: store.campaign.collectionTitle,
        productIds: products.slice(0, 4).map((p) => String(p.id)),
      });

      logger.log(
        `${store.name} (${store.slug}): ${products.length} produtos · ${store.pitch}`,
      );
    }

    // Marca como concluído só DEPOIS do sucesso: se algo falhar no meio, o
    // marcador não é escrito e o próximo deploy tenta de novo.
    await markers.insertOne({ _id: SHOWCASE_MARKER, seededAt: new Date() });
    logger.log(`${STORES.length} lojas de demonstração prontas. 🌸`);
  } catch (err) {
    new Logger('SeedShowcase').error('Falha no seed do showcase', err as Error);
    process.exitCode = 1;
  } finally {
    await app.close();
  }
}

void seedShowcase();
