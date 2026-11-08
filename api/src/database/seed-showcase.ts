import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { getConnectionToken, getModelToken } from '@nestjs/mongoose';
import { Collection, Connection, Model } from 'mongoose';
import { AppModule } from '../app.module';
import { enterTenant, tenantStoreOf } from '../common/tenant-context';
import { Campaign, CampaignDocument } from '../modules/campaigns/schemas/campaign.schema';
import { Product, ProductDocument } from '../modules/products/schemas/product.schema';
import { ShowcaseItem, ShowcaseItemDocument } from '../modules/showcase/schemas/showcase-item.schema';
import { HomeSection, Settings, SettingsDocument, StoreTheme } from '../modules/settings/schemas/settings.schema';
import { Tenant, TenantDocument } from '../modules/tenants/schemas/tenant.schema';

const SHOWCASE_MARKER = 'showcase-v5';
interface SeedMarker { _id: string; seededAt: Date }

interface ShowcaseStore {
  slug: string;
  name: string;
  pitch: string;
  profile: { personality: string; occasions: string[]; goal: string; region: string };
  theme: Partial<StoreTheme>;
  homeSections: HomeSection[];
  campaign: { name: string; slug: string; collectionTitle: string; announcementText: string; accentColor: string; startsInDays: number; endsInDays: number };
  products: Partial<Product>[];
}

function sections(...enabled: HomeSection['key'][]): HomeSection[] {
  const all: HomeSection['key'][] = ['hero', 'dailyPick', 'manifesto', 'collections', 'stats', 'featured', 'process', 'stories', 'events', 'testimonials', 'cta'];
  const on = new Set(enabled);
  return [...enabled.map((key) => ({ key, enabled: true })), ...all.filter((key) => !on.has(key)).map((key) => ({ key, enabled: false }))];
}

const STORES: ShowcaseStore[] = [
  {
    slug: 'carta-de-amor', name: 'Carta de Amor',
    pitch: 'Romântica — cereja e rosé, banner imersivo e presentes para dois.',
    profile: { personality: 'romantica', occasions: ['namoro', 'aniversario', 'casamento'], goal: 'presentear', region: 'São Paulo, SP' },
    theme: {
      primaryColor: '#7d2038', accentColor: '#e4a0b4', backgroundColor: '#fff5f6', fontPreset: 'elegante', cornerStyle: 'romantico', heroStyle: 'imersivo', heroHeight: 'medio',
      productGridColumns: '2', headerLogoPosition: 'center', headerStyle: 'transparent', productCardStyle: 'shadow', contentDensity: 'airy',
      tagline: 'Flores para dizer eu te amo', heroTitle: 'Toda história de amor merece flores',
      heroSubtitle: 'Buquês exuberantes, caixas-surpresa e gestos pensados para transformar o dia de alguém.',
      heroImage: '/images/showcase/carta-hero.png', heroEyebrow: 'Gestos que ficam', heroCtaLabel: 'Escolher um presente', heroOverlay: 'leve',
      productImageRatio: 'portrait45', stickyHeader: 'on', cardHover: 'zoom',
      manifestoText: 'Escolhemos cada flor como quem escolhe uma palavra: para o pedido de desculpas, a saudade e o começo de uma vida a dois.',
      ctaTitle: 'Monte uma surpresa inesquecível', ctaSubtitle: 'Conte a ocasião e criamos um presente com a sua história.',
      announcementText: 'Bilhete manuscrito grátis em todos os pedidos 💌', footerHours: 'Todos os dias: 9h às 20h', footerAddress: 'Rua dos Lírios, 180 — Pinheiros, São Paulo/SP',
    },
    homeSections: sections('hero', 'featured', 'manifesto', 'stories', 'testimonials', 'cta'),
    campaign: { name: 'Cartas para Dois', slug: 'cartas-para-dois', collectionTitle: 'Cartas para Dois', announcementText: 'Cartas para Dois: um detalhe a mais em cada entrega 💌', accentColor: '#bd4564', startsInDays: 20, endsInDays: 34 },
    products: [
      { slug: 'buque-beijo-de-rosa', name: 'Buquê Beijo de Rosa', shortDescription: 'Rosas colombianas, astromélias e fita de cetim rosé.', description: 'Uma composição volumosa em tons de rosa e vinho para declarações que pedem presença.', category: 'romance', price: 22900, cost: 12400, discountPrice: 19900, images: ['/images/showcase/carta-product.png'], stock: 14, isActive: true, isFeatured: true },
      { slug: 'caixa-nos-dois', name: 'Caixa Nós Dois', shortDescription: 'Rosas, trufas artesanais e foto polaroid em box vermelho.', description: 'Box presenteável com flores frescas, doces e espaço para uma memória do casal.', category: 'presentes', price: 24900, cost: 13600, discountPrice: null, images: ['/images/products/caixa-encanto.png'], stock: 9, isActive: true, isFeatured: true },
      { slug: 'arranjo-saudade', name: 'Arranjo Saudade', shortDescription: 'Flores rosadas em vaso de cerâmica com cartão manuscrito.', description: 'Arranjo delicado para aproximar quem está longe, com mensagem escrita à mão.', category: 'eventos', price: 17900, cost: 9600, discountPrice: null, images: ['/images/showcase/carta-caixa.webp'], stock: 11, isActive: true, isFeatured: true },
      { slug: 'buque-alianca', name: 'Buquê Aliança', shortDescription: 'Rosas brancas e lisianthus para pedidos e celebrações.', description: 'Leveza e elegância para noivados, pedidos de casamento e recomeços.', category: 'romance', price: 28900, cost: 15800, discountPrice: null, images: ['/images/products/romance-eterno.png'], stock: 6, isActive: true, isFeatured: true },
      { slug: 'mini-buque-amor', name: 'Mini Buquê Amor', shortDescription: 'Um pequeno gesto com flores da estação e laço de veludo.', description: 'Pequeno no tamanho, enorme no significado: ideal para surpreender sem data marcada.', category: 'romance', price: 8900, cost: 4500, discountPrice: null, images: ['/images/products/arranjo-aurora.png'], stock: 24, isActive: true, isFeatured: false },
      { slug: 'buque-paixao-24-rosas', name: 'Buquê Paixão 24 Rosas', shortDescription: 'Vinte e quatro rosas vermelhas com laço de veludo.', description: 'O clássico das grandes declarações, montado com rosas de haste longa e acabamento em veludo.', category: 'romance', price: 34900, cost: 18900, discountPrice: null, images: ['/images/products/paixao-vermelha.png'], stock: 50, isActive: true, isFeatured: false },
    ],
  },
  {
    slug: 'casa-dos-cactos', name: 'Casa dos Cactos',
    pitch: 'Cactos — areia e terracota, visual solar e guia de cuidados em cada vaso.',
    profile: { personality: 'natural', occasions: ['casa-nova', 'aniversario', 'presente'], goal: 'decorar', region: 'São Paulo, SP' },
    theme: {
      primaryColor: '#3f6650', accentColor: '#d47b42', backgroundColor: '#f8f1e5', fontPreset: 'editorial', cornerStyle: 'suave', heroStyle: 'moldura', heroSecondaryCta: 'off', heroHeight: 'medio',
      productGridColumns: '3', headerLogoPosition: 'center', headerStyle: 'transparent', productCardStyle: 'border', contentDensity: 'balanced',
      tagline: 'Cactos, vasos e sol', heroTitle: 'Pequenos desertos para morar',
      heroSubtitle: 'Cactos resistentes, vasos artesanais e presentes que ficam bonitos mesmo para quem esquece de regar.',
      heroImage: '/images/showcase/cactos-hero.png', heroEyebrow: 'Plantas com personalidade', heroCtaLabel: 'Ver os cactos', heroOverlay: 'leve',
      productImageRatio: 'square', stickyHeader: 'on', cardHover: 'overlay',
      manifestoText: 'Cada cacto tem seu ritmo. Entregamos a espécie certa para a luz da sua casa, com vaso e instruções simples.',
      ctaTitle: 'Encontre seu cacto', ctaSubtitle: 'Diga quanta luz entra pela janela e indicamos o seu novo companheiro.',
      announcementText: 'Frete grátis acima de R$ 120 🌵', footerHours: 'Seg a Sáb: 9h às 18h', footerAddress: 'Rua Harmonia, 920 — Vila Madalena, São Paulo/SP',
    },
    homeSections: sections('hero', 'featured', 'process', 'stats', 'collections', 'cta'),
    campaign: { name: 'Sol de Inverno', slug: 'sol-de-inverno', collectionTitle: 'Sol de Inverno', announcementText: 'Sol de Inverno: vasos com 15% de desconto ☀️', accentColor: '#bf713a', startsInDays: 12, endsInDays: 19 },
    products: [
      { slug: 'cacto-mandacaru', name: 'Cacto Mandacaru', shortDescription: 'Mandacaru jovem em vaso de barro queimado.', description: 'Cacto de presença escultural para varandas e ambientes com bastante sol.', category: 'presentes', price: 7900, cost: 3600, discountPrice: null, images: ['/images/showcase/cactos-product.png'], stock: 18, isActive: true, isFeatured: true },
      { slug: 'trio-deserto', name: 'Trio Deserto', shortDescription: 'Três cactos mini em vasos de cimento pigmentado.', description: 'Composição fácil de cuidar para estante, mesa de trabalho ou presente.', category: 'presentes', price: 9900, cost: 4700, discountPrice: 7900, images: ['/images/products/mini-suculentas.png'], stock: 22, isActive: true, isFeatured: true },
      { slug: 'cacto-bola-terracota', name: 'Cacto Bola Terracota', shortDescription: 'Cacto redondo em vaso terracota com acabamento fosco.', description: 'Peça compacta e solar que traz textura ao décor.', category: 'presentes', price: 6900, cost: 3100, discountPrice: null, images: ['/images/showcase/cactos-colecao.webp'], stock: 15, isActive: true, isFeatured: true },
      { slug: 'jardim-pedra', name: 'Jardim de Pedra', shortDescription: 'Mini paisagem com cactos, pedriscos e bandeja de cerâmica.', description: 'Um microjardim pronto para decorar aparadores e mesas de centro.', category: 'eventos', price: 15900, cost: 7600, discountPrice: null, images: ['/images/showcase/cactos-colecao.webp'], stock: 8, isActive: true, isFeatured: true },
      { slug: 'kit-primeiro-cacto', name: 'Kit Primeiro Cacto', shortDescription: 'Cacto, vaso, pazinha e guia de cuidados para iniciantes.', description: 'Tudo para começar uma coleção sem complicação.', category: 'presentes', price: 11900, cost: 5600, discountPrice: null, images: ['/images/products/mini-suculentas.png'], stock: 13, isActive: true, isFeatured: false },
      { slug: 'vaso-sol-nascente', name: 'Vaso Sol Nascente', shortDescription: 'Vaso artesanal laranja para cactos médios.', description: 'Cerâmica autoral que valoriza espécies de formas marcantes.', category: 'presentes', price: 12900, cost: 6100, discountPrice: null, images: ['/images/showcase/cactos-product.png'], stock: 10, isActive: true, isFeatured: false },
    ],
  },
  {
    slug: 'miudezas-floridas', name: 'Miudezas Floridas',
    pitch: 'Lembrancinhas — coral e azul-pó, catálogo acessível para festas e eventos.',
    profile: { personality: 'vibrante', occasions: ['aniversario', 'casamento', 'eventos'], goal: 'lembrancinhas', region: 'São Paulo, SP' },
    theme: {
      primaryColor: '#d45f55', accentColor: '#5f9fa5', backgroundColor: '#fff8f1', fontPreset: 'moderno', cornerStyle: 'romantico', heroStyle: 'faixa_compacta', heroHeight: 'medio',
      productGridColumns: '3', headerLogoPosition: 'center', headerStyle: 'solid', productCardStyle: 'clean', contentDensity: 'compact',
      tagline: 'Pequenos presentes, grandes memórias', heroTitle: 'A festa termina, a lembrança fica',
      heroSubtitle: 'Lembrancinhas florais e kits personalizados para celebrar aniversários, casamentos e encontros.',
      heroImage: '/images/showcase/lembrancas-hero.png', heroEyebrow: 'Detalhes feitos sob medida', heroCtaLabel: 'Montar meu evento', heroOverlay: 'medio',
      productImageRatio: 'square', stickyHeader: 'off', cardHover: 'overlay',
      manifestoText: 'Criamos detalhes que cabem na mão e carregam a identidade da sua festa, do tag ao último laço.',
      ctaTitle: 'Personalize sua festa', ctaSubtitle: 'Envie suas cores, tema e quantidade. A gente monta uma proposta.',
      announcementText: 'Pedidos para eventos a partir de 20 unidades 🎁', footerHours: 'Seg a Sex: 9h às 18h · Sáb: 9h às 13h', footerAddress: 'Rua das Acácias, 75 — Moema, São Paulo/SP',
    },
    homeSections: sections('hero', 'featured', 'collections', 'process', 'testimonials', 'cta'),
    campaign: { name: 'Festa com Afeto', slug: 'festa-com-afeto', collectionTitle: 'Festa com Afeto', announcementText: 'Festa com Afeto: combos para comemorar mais.', accentColor: '#e38b57', startsInDays: 30, endsInDays: 60 },
    products: [
      { slug: 'vasinho-lembranca', name: 'Vasinho Lembrança', shortDescription: 'Mini vasinho com suculenta e tag personalizada.', description: 'Lembrancinha viva para convidados levarem um pedacinho da festa para casa.', category: 'presentes', price: 1800, cost: 800, discountPrice: null, images: ['/images/showcase/lembrancas-product.png'], stock: 100, isActive: true, isFeatured: true },
      { slug: 'sache-flor-de-lavanda', name: 'Sachê Flor de Lavanda', shortDescription: 'Sachê perfumado em tecido com laço e tag do evento.', description: 'Um mimo perfumado, delicado e fácil de personalizar com nome e data.', category: 'presentes', price: 1400, cost: 550, discountPrice: null, images: ['/images/showcase/lembrancas-mesa.webp'], stock: 120, isActive: true, isFeatured: true },
      { slug: 'kit-mesa-afeto', name: 'Kit Mesa com Afeto', shortDescription: 'Cartão, mini flor seca e marcador de lugar.', description: 'Detalhes coordenados para deixar cada lugar à mesa mais especial.', category: 'eventos', price: 2200, cost: 1000, discountPrice: null, images: ['/images/events/dia-das-maes.png'], stock: 80, isActive: true, isFeatured: true },
      { slug: 'cartao-agradecimento-festa', name: 'Cartão Obrigado por Vir', shortDescription: 'Cartão floral em papel texturizado com envelope.', description: 'Agradecimento elegante para acompanhar cada lembrança.', category: 'cartoes', price: 900, cost: 300, discountPrice: null, images: ['/images/products/caixa-encanto.png'], stock: 200, isActive: true, isFeatured: true },
      { slug: 'mini-buque-madrinha', name: 'Mini Buquê da Madrinha', shortDescription: 'Buquê compacto para presentear pessoas especiais.', description: 'Uma versão pequena e charmosa para madrinhas, professoras e anfitriãs.', category: 'presentes', price: 4900, cost: 2200, discountPrice: null, images: ['/images/products/buque-primavera.png'], stock: 35, isActive: true, isFeatured: false },
      { slug: 'tag-floral-personalizada', name: 'Tag Floral Personalizada', shortDescription: 'Cartela de tags com arte e mensagem do seu evento.', description: 'Acabamento final para embalagens, doces e lembrancinhas.', category: 'cartoes', price: 1200, cost: 400, discountPrice: null, images: ['/images/showcase/lembrancas-mesa.webp'], stock: 150, isActive: true, isFeatured: false },
    ],
  },
  {
    slug: 'jardim-da-despedida', name: 'Jardim da Despedida',
    pitch: 'Funeral — azul ardósia e marfim, linguagem serena e atendimento discreto.',
    profile: { personality: 'sofisticada', occasions: ['funeral', 'homenagem', 'condolencias'], goal: 'homenagear', region: 'São Paulo, SP' },
    theme: {
      primaryColor: '#3d5360', accentColor: '#b5a78b', backgroundColor: '#f4f3ef', fontPreset: 'classico', cornerStyle: 'suave', heroStyle: 'imersivo', heroSecondaryCta: 'off', heroHeight: 'medio',
      productGridColumns: '3', headerLogoPosition: 'center', headerStyle: 'transparent', productCardStyle: 'border', contentDensity: 'airy',
      tagline: 'Homenagens florais com respeito', heroTitle: 'Uma despedida à altura de uma vida',
      heroSubtitle: 'Coroas, buquês e arranjos de condolências entregues com pontualidade, cuidado e discrição.',
      heroImage: '/images/showcase/funeral-hero.png', heroEyebrow: 'Atendimento em todos os momentos', heroCtaLabel: 'Falar com a equipe', heroOverlay: 'medio',
      productImageRatio: 'portrait45', stickyHeader: 'on', cardHover: 'none',
      manifestoText: 'Em momentos difíceis, cuidamos do gesto para que a família possa cuidar do essencial. Cada homenagem é montada e entregue com atenção.',
      ctaTitle: 'Fale com nossa equipe', ctaSubtitle: 'Atendimento humano para escolher uma homenagem adequada à ocasião.',
      announcementText: 'Atendimento emergencial 24 horas · entrega em até 3h', footerHours: 'Atendimento: todos os dias, 7h às 22h', footerAddress: 'Av. Dr. Arnaldo, 640 — Sumaré, São Paulo/SP',
    },
    homeSections: sections('hero', 'featured', 'manifesto', 'testimonials', 'process', 'cta'),
    campaign: { name: 'Homenagens com Presença', slug: 'homenagens-com-presenca', collectionTitle: 'Homenagens com Presença', announcementText: 'Homenagens com Presença: entrega cuidadosa em toda a capital.', accentColor: '#8e8068', startsInDays: 45, endsInDays: 75 },
    products: [
      { slug: 'coroa-serenidade', name: 'Coroa Serenidade', shortDescription: 'Coroa de flores brancas e folhagens em acabamento discreto.', description: 'Homenagem clássica e respeitosa para cerimônias de despedida.', category: 'eventos', price: 42900, cost: 22600, discountPrice: null, images: ['/images/showcase/funeral-product.png'], stock: 5, isActive: true, isFeatured: true },
      { slug: 'coroa-luz', name: 'Coroa Luz', shortDescription: 'Coroa com lírios, rosas e faixa de homenagem.', description: 'Composição clara e luminosa para transmitir carinho e paz.', category: 'eventos', price: 49900, cost: 26700, discountPrice: null, images: ['/images/products/coroa-serena.png'], stock: 4, isActive: true, isFeatured: true },
      { slug: 'arranjo-condolencias', name: 'Arranjo Condolências', shortDescription: 'Arranjo de mesa em branco e verde com cartão.', description: 'Uma homenagem delicada para velórios, capelas e recepções da família.', category: 'eventos', price: 26900, cost: 14100, discountPrice: null, images: ['/images/showcase/funeral-arranjo.webp'], stock: 8, isActive: true, isFeatured: true },
      { slug: 'buque-lembranca', name: 'Buquê Lembrança', shortDescription: 'Flores brancas e lilases em embalagem sóbria.', description: 'Buquê para enviar à família com uma mensagem de afeto e respeito.', category: 'presentes', price: 19900, cost: 10300, discountPrice: null, images: ['/images/products/jardim-de-lis.png'], stock: 10, isActive: true, isFeatured: true },
      { slug: 'cesta-conforto', name: 'Cesta Conforto', shortDescription: 'Flores suaves, chá e cartão de apoio à família.', description: 'Um gesto de cuidado para os dias que seguem a despedida.', category: 'presentes', price: 23900, cost: 12400, discountPrice: null, images: ['/images/showcase/funeral-arranjo.webp'], stock: 6, isActive: true, isFeatured: false },
      { slug: 'faixa-homenagem', name: 'Faixa de Homenagem', shortDescription: 'Faixa personalizada com impressão e acabamento nobre.', description: 'Mensagem escolhida pela família para acompanhar a coroa floral.', category: 'eventos', price: 3900, cost: 1500, discountPrice: null, images: ['/images/products/coroa-serena.png'], stock: 30, isActive: true, isFeatured: false },
    ],
  },
  {
    slug: 'flor-de-feira', name: 'Flor de Feira',
    pitch: 'Feira — girassol e verde-folha, tipografia urbana e flores colhidas no dia.',
    profile: { personality: 'vibrante', occasions: ['aniversario', 'presente', 'casa-nova'], goal: 'presentear', region: 'Belo Horizonte, MG' },
    theme: {
      primaryColor: '#2f5d3a', accentColor: '#f2b632', backgroundColor: '#fffbea', fontPreset: 'urbano', cornerStyle: 'reto', heroStyle: 'split_sangrado', heroHeight: 'medio',
      productGridColumns: '4', headerLogoPosition: 'left', headerStyle: 'solid', productCardStyle: 'editorial', contentDensity: 'compact',
      tagline: 'Flores frescas, direto da feira', heroTitle: 'Colhidas de manhã, na sua mesa à tarde',
      heroSubtitle: 'Buquês da estação montados na hora, a preço de feira. Tulipas, peônias e lírios que mudam toda semana.',
      heroImage: '/images/sobre.png', heroEyebrow: 'Feito na hora', heroCtaLabel: 'Ver as flores de hoje', heroOverlay: 'nenhum',
      productImageRatio: 'portrait34', stickyHeader: 'on', cardHover: 'zoom',
      manifestoText: 'Compramos dos produtores toda madrugada e montamos cada buquê na hora. Sem estoque parado, sem flor cansada.',
      ctaTitle: 'Assine flores toda semana', ctaSubtitle: 'Um buquê fresco na sua porta, toda sexta, com a flor da estação.',
      announcementText: 'Entrega no mesmo dia para pedidos até 14h 🌻', footerHours: 'Ter a Dom: 7h às 19h', footerAddress: 'Mercado Central, loja 112 — Centro, Belo Horizonte/MG',
    },
    homeSections: sections('hero', 'featured', 'manifesto', 'collections', 'stats', 'testimonials', 'cta'),
    campaign: { name: 'Feira de Primavera', slug: 'feira-de-primavera', collectionTitle: 'Feira de Primavera', announcementText: 'Feira de Primavera: tulipas com 20% off 🌷', accentColor: '#e0a21c', startsInDays: 15, endsInDays: 40 },
    products: [
      { slug: 'buque-tulipas-da-estacao', name: 'Buquê Tulipas da Estação', shortDescription: 'Tulipas coloridas com mosquitinho e folhagem fresca.', description: 'O buquê mais pedido da feira: alegre, leve e montado na hora.', category: 'presentes', price: 11900, cost: 5900, discountPrice: 9900, images: ['/images/products/buque-primavera.png'], stock: 30, isActive: true, isFeatured: true },
      { slug: 'buque-colhido-na-hora', name: 'Buquê Colhido na Hora', shortDescription: 'Rosas, cravos e folhagens escolhidos pela florista.', description: 'Deixe a florista escolher: o melhor da banca do dia em um buquê único.', category: 'presentes', price: 8900, cost: 4200, discountPrice: null, images: ['/images/sobre.png'], stock: 25, isActive: true, isFeatured: true },
      { slug: 'vaso-peonias', name: 'Vaso de Peônias', shortDescription: 'Peônias rosadas e eucalipto em vaso de cerâmica.', description: 'Peônias da estação em vaso de cerâmica crua, pronto para a mesa.', category: 'eventos', price: 16900, cost: 8800, discountPrice: null, images: ['/images/products/arranjo-aurora.png'], stock: 12, isActive: true, isFeatured: true },
      { slug: 'braco-de-lirios', name: 'Braço de Lírios', shortDescription: 'Lírios brancos perfumados embrulhados em papel kraft.', description: 'Lírios em botão que abrem ao longo da semana e perfumam a casa inteira.', category: 'presentes', price: 9900, cost: 4800, discountPrice: null, images: ['/images/products/jardim-de-lis.png'], stock: 18, isActive: true, isFeatured: true },
      { slug: 'combo-feira-completa', name: 'Combo Feira Completa', shortDescription: 'Três arranjos e duas caixinhas para presentear.', description: 'Para encher a casa ou distribuir carinho: arranjos variados com embalagem de presente.', category: 'presentes', price: 24900, cost: 12800, discountPrice: 21900, images: ['/images/events/dia-das-maes.png'], stock: 8, isActive: true, isFeatured: false },
      { slug: 'trio-suculentas-feira', name: 'Trio de Suculentas', shortDescription: 'Suculentas em vasinhos de cimento.', description: 'O mimo verde que vive bem em qualquer canto da casa.', category: 'presentes', price: 5900, cost: 2600, discountPrice: null, images: ['/images/products/mini-suculentas.png'], stock: 40, isActive: true, isFeatured: false },
    ],
  },
];

/**
 * Vitrines do carrossel "Lojas na plataforma" (landing da plataforma). As
 * imagens são capturas das lojas acima, geradas com o seed rodando e salvas em
 * `public/images/showcase/vitrines/`. Trocar uma loja aqui pede um print novo.
 */
const CAROUSEL: { slug: string; image: string; mobile: string }[] = [
  { slug: 'carta-de-amor', image: '/images/showcase/vitrines/carta-de-amor.webp', mobile: '/images/showcase/vitrines/carta-de-amor-mobile.webp' },
  { slug: 'flor-de-feira', image: '/images/showcase/vitrines/flor-de-feira.webp', mobile: '/images/showcase/vitrines/flor-de-feira-mobile.webp' },
  { slug: 'casa-dos-cactos', image: '/images/showcase/vitrines/casa-dos-cactos.webp', mobile: '/images/showcase/vitrines/casa-dos-cactos-mobile.webp' },
  { slug: 'jardim-da-despedida', image: '/images/showcase/vitrines/jardim-da-despedida.webp', mobile: '/images/showcase/vitrines/jardim-da-despedida-mobile.webp' },
  { slug: 'miudezas-floridas', image: '/images/showcase/vitrines/miudezas-floridas.webp', mobile: '/images/showcase/vitrines/miudezas-floridas-mobile.webp' },
];

function inDays(days: number): Date { const date = new Date(); date.setDate(date.getDate() + days); return date; }

async function seedShowcase() {
  const logger = new Logger('SeedShowcase');
  if (process.env.SEED_SHOWCASE !== 'true') { logger.log('SEED_SHOWCASE != "true" — showcase não será semeado (pulando).'); return; }
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['log', 'error', 'warn'] });
  try {
    const config = app.get(ConfigService);
    const markers = app.get<Connection>(getConnectionToken()).collection('seed_markers') as unknown as Collection<SeedMarker>;
    if (await markers.findOne({ _id: SHOWCASE_MARKER })) { logger.log('Showcase já semeado (marcador ' + SHOWCASE_MARKER + ' presente) — pulando.'); return; }
    const tenantModel = app.get<Model<TenantDocument>>(getModelToken(Tenant.name));
    const settingsModel = app.get<Model<SettingsDocument>>(getModelToken(Settings.name));
    const productModel = app.get<Model<ProductDocument>>(getModelToken(Product.name));
    const campaignModel = app.get<Model<CampaignDocument>>(getModelToken(Campaign.name));
    const showcaseModel = app.get<Model<ShowcaseItemDocument>>(getModelToken(ShowcaseItem.name));
    const platformDomain = config.get<string>('platformDomain') ?? 'floruna.com.br';
    const defaultSlug = config.get<string>('defaultTenantSlug') ?? 'flora-lis';
    if (STORES.some((store) => store.slug === defaultSlug)) throw new Error('O slug da loja padrão também está no showcase.');
    for (const store of STORES) {
      const tenant = await tenantModel.findOneAndUpdate({ slug: store.slug }, { $set: { name: store.name, profile: store.profile }, $setOnInsert: { slug: store.slug, plan: 'pro', status: 'active', onboardingCompleted: true, goLiveAt: new Date() } }, { upsert: true, new: true, setDefaultsOnInsert: true });
      enterTenant(tenantStoreOf(tenant));
      await settingsModel.findOneAndUpdate({}, { $set: { theme: store.theme, homeSections: store.homeSections } }, { upsert: true, new: true, setDefaultsOnInsert: true });
      await productModel.deleteMany({});
      const products = await productModel.insertMany(store.products);
      await campaignModel.deleteMany({});
      await campaignModel.create({
        name: store.campaign.name,
        slug: store.campaign.slug,
        published: true,
        startsAt: inDays(store.campaign.startsInDays),
        endsAt: inDays(store.campaign.endsInDays),
        heroTitle: store.theme.heroTitle,
        heroSubtitle: store.theme.heroSubtitle,
        heroImage: store.theme.heroImage,
        ctaLabel: 'Ver a seleção',
        accentColor: store.campaign.accentColor,
        announcementText: store.campaign.announcementText,
        showCountdown: true,
        collectionTitle: store.campaign.collectionTitle,
        productIds: products.slice(0, 4).map((product) => String(product.id)),
      });
      logger.log(store.name + ' (' + store.slug + '): ' + products.length + ' produtos · ' + store.pitch);
    }
    // Carrossel da landing: upsert pelo nome da loja, para não duplicar nem
    // apagar vitrines que o superadmin cadastrou à mão.
    for (const [order, entry] of CAROUSEL.entries()) {
      const store = STORES.find((s) => s.slug === entry.slug);
      if (!store) throw new Error('Vitrine do carrossel sem loja: ' + entry.slug);
      await showcaseModel.findOneAndUpdate(
        { storeName: store.name },
        { $set: { imageUrl: entry.image, mobileImageUrl: entry.mobile, url: 'https://' + store.slug + '.' + platformDomain, order, active: true } },
        { upsert: true, setDefaultsOnInsert: true },
      );
    }
    await markers.insertOne({ _id: SHOWCASE_MARKER, seededAt: new Date() });
    logger.log(STORES.length + ' lojas de demonstração prontas. 🌸');
  } catch (err) {
    new Logger('SeedShowcase').error('Falha no seed do showcase', err as Error);
    process.exitCode = 1;
  } finally { await app.close(); }
}

void seedShowcase();
