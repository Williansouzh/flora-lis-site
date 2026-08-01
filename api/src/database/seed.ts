import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { getModelToken } from '@nestjs/mongoose';
import * as bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { Model, Types } from 'mongoose';
import { AppModule } from '../app.module';
import { enterTenant, tenantStoreOf } from '../common/tenant-context';
import { Tenant, TenantDocument } from '../modules/tenants/schemas/tenant.schema';
import { Campaign, CampaignDocument } from '../modules/campaigns/schemas/campaign.schema';
import { Customer, CustomerDocument } from '../modules/customers/schemas/customer.schema';
import { Event, EventDocument } from '../modules/events/schemas/event.schema';
import {
  Order,
  OrderDocument,
  type OrderStatus,
} from '../modules/orders/schemas/order.schema';
import {
  PickupPoint,
  PickupPointDocument,
} from '../modules/pickup-points/schemas/pickup-point.schema';
import { Product, ProductDocument } from '../modules/products/schemas/product.schema';
import { StockLot, StockLotDocument } from '../modules/stock/schemas/stock-lot.schema';
import {
  StockMovement,
  StockMovementDocument,
} from '../modules/stock/schemas/stock-movement.schema';
import {
  AdminUser,
  AdminUserDocument,
} from '../modules/users/schemas/admin-user.schema';
import {
  extraProductSeeds,
  eventSeeds,
  pickupPointSeeds,
  productSeeds,
} from './seed-data';
import { assertProductionSeedIsExplicit } from './seed-guard';

type DemoCustomerSeed = {
  name: string;
  email: string;
  phone: string;
  password: string;
};

const demoCustomerSeeds: DemoCustomerSeed[] = [
  {
    name: 'Ana Lisboa',
    email: 'ana.demo@floraelis.com.br',
    phone: '(11) 98888-1001',
    password: 'cliente123',
  },
  {
    name: 'Bruno Jardim',
    email: 'bruno.demo@floraelis.com.br',
    phone: '(11) 98888-1002',
    password: 'cliente123',
  },
  {
    name: 'Camila Flores',
    email: 'camila.demo@floraelis.com.br',
    phone: '(11) 98888-1003',
    password: 'cliente123',
  },
  {
    name: 'Daniel Rosa',
    email: 'daniel.demo@floraelis.com.br',
    phone: '(11) 98888-1004',
    password: 'cliente123',
  },
];

const demoGuestNames = [
  'Marina Alves',
  'Paulo Henrique',
  'Juliana Costa',
  'Rafael Nogueira',
  'Sofia Martins',
  'Felipe Andrade',
  'Patricia Souza',
  'Guilherme Lopes',
];

const demoGuestPhones = [
  '(11) 97777-2001',
  '(11) 97777-2002',
  '(11) 97777-2003',
  '(11) 97777-2004',
  '(11) 97777-2005',
  '(11) 97777-2006',
  '(11) 97777-2007',
  '(11) 97777-2008',
];

const demoNeighborhoods = [
  'Jardim Paulista',
  'Vila Mariana',
  'Pinheiros',
  'Brooklin',
  'Moema',
  'Higienópolis',
  'Tatuapé',
  'Santana',
];

const demoStreets = [
  'Rua das Acácias',
  'Alameda Lorena',
  'Rua dos Girassóis',
  'Av. das Flores',
  'Rua Violeta',
  'Rua das Orquídeas',
  'Alameda dos Jardins',
  'Rua das Rosas',
];

const demoZipCodes = [
  '01424-001',
  '04101-000',
  '05407-002',
  '04538-003',
  '04001-004',
  '01234-005',
  '03333-006',
  '02020-007',
];

const demoStatuses: OrderStatus[] = [
  'pendente',
  'confirmado',
  'em_preparo',
  'em_entrega',
  'entregue',
];

type DemoOrderItem = {
  productId: string;
  name: string;
  variantLabel: string | null;
  unitPrice: number;
  unitCost: number;
  quantity: number;
};

type DemoProduct = {
  id: string;
  _id: unknown;
  name: string;
  price: number;
  discountPrice: number | null;
  cost: number | null;
  stock: number;
};

type DemoPickupPoint = {
  id: string;
  street: string;
  number: string;
  complement?: string | null;
  neighborhood: string;
  city: string;
  state: string;
  name: string;
};

type DemoCustomer = {
  id: string;
  _id: unknown;
  name: string;
  phone: string;
};

function inDays(days: number): Date {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d;
}

function futureIso(days: number): string {
  return inDays(days).toISOString();
}

/**
 * Três campanhas cobrindo os três estados reais do sistema (`CampaignState`):
 * ativa agora, agendada no futuro e encerrada no passado. As janelas são
 * relativas ao instante do seed — não datas fixas — para que "ativa agora"
 * continue ativa não importa quando o seed rodar (o mesmo motivo por trás de
 * `inDays`/`futureIso` para os pedidos de demonstração).
 *
 * Sem sobreposição de propósito: mais de uma campanha `isActiveNow` ao mesmo
 * tempo é uma situação real que o sistema resolve (a mais urgente vence — ver
 * `campaigns.service.ts`), mas não é o que este seed quer demonstrar.
 */
function campaignSeeds(products: DemoProduct[]): Partial<Campaign>[] {
  const heroImage = (id: string) => `/templates/${id}/hero.svg`;

  return [
    {
      name: 'Coleção da Estação',
      slug: 'colecao-da-estacao',
      published: true,
      startsAt: inDays(-4),
      endsAt: inDays(10),
      heroTitle: 'A coleção da estação chegou',
      heroSubtitle: 'Arranjos selecionados para os próximos dias — enquanto durar a temporada.',
      heroImage: heroImage('editorial'),
      ctaLabel: 'Ver a coleção',
      /*
       * `--dourado` sofre override por este valor enquanto a campanha está
       * ativa, e é consumido em contextos MUITO diferentes (números
       * decorativos a 60% de opacidade sobre `tinta`, quase preto). Um tom
       * terracota mais escuro (ex. #c9704f) passa por baixo de 3:1 nesse
       * contexto — falha WCAG mesmo sendo aria-hidden, porque contraste de
       * cor é sobre percepção visual, não sobre a árvore de acessibilidade.
       * #e8ba8a fica ~4.5:1 mesmo já esmaecido, com folga real.
       */
      accentColor: '#e8ba8a',
      announcementText: '🌸 Coleção da estação no ar — peças selecionadas por tempo limitado.',
      showCountdown: true,
      collectionTitle: 'Selecionados da coleção da estação',
      productIds: products.slice(0, 4).map((p) => p.id),
    },
    {
      name: 'Dia dos Namorados',
      slug: 'dia-dos-namorados',
      published: true,
      startsAt: inDays(25),
      endsAt: inDays(40),
      heroTitle: 'Um presente que fala por você',
      heroSubtitle: 'Reserve com antecedência o arranjo de Dia dos Namorados.',
      heroImage: heroImage('romantico'),
      ctaLabel: 'Reservar o meu',
      accentColor: '#8a3a4a',
      announcementText: '💌 Dia dos Namorados chegando — garanta o seu arranjo.',
      showCountdown: true,
      collectionTitle: 'Seleção Dia dos Namorados',
      productIds: products.slice(4, 8).map((p) => p.id),
    },
    {
      name: 'Dia das Mães',
      slug: 'dia-das-maes',
      published: true,
      startsAt: inDays(-70),
      endsAt: inDays(-56),
      heroTitle: 'Para quem cuidou de tudo',
      heroSubtitle: 'Arranjos especiais para celebrar as mães.',
      heroImage: heroImage('botanico'),
      ctaLabel: 'Ver a seleção',
      accentColor: '#3f4a34',
      announcementText: 'Dia das Mães: frete grátis nos arranjos da seleção 🌷',
      showCountdown: false,
      collectionTitle: 'Seleção Dia das Mães',
      productIds: products.slice(8, 12).map((p) => p.id),
    },
  ];
}

function mulberry32(seed: number): () => number {
  return () => {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rng: () => number, values: readonly T[]): T {
  return values[Math.floor(rng() * values.length)] as T;
}

function buildAddress(index: number, customerName: string) {
  const neighborhood = demoNeighborhoods[index % demoNeighborhoods.length];
  const street = demoStreets[index % demoStreets.length];
  const zipCode = demoZipCodes[index % demoZipCodes.length];
  return {
    recipientName: customerName,
    street,
    number: String(100 + index),
    complement: index % 3 === 0 ? 'Apto 12' : index % 3 === 1 ? 'Casa' : '',
    neighborhood,
    city: 'São Paulo',
    state: 'SP',
    zipCode,
    deliveryNotes:
      index % 4 === 0 ? 'Deixar com a portaria, por favor.' : 'Ligar antes de entregar.',
  };
}

function buildPickupSnapshot(
  index: number,
  pickupPoints: DemoPickupPoint[],
) {
  const point = pickupPoints[index % pickupPoints.length];
  const address = `${point.street}, ${point.number}${
    point.complement ? ` - ${point.complement}` : ''
  } — ${point.neighborhood}, ${point.city}/${point.state}`;
  return {
    pointId: point.id,
    name: point.name,
    address,
  };
}

function buildDemoOrders(params: {
  products: DemoProduct[];
  pickupPoints: DemoPickupPoint[];
  customers: DemoCustomer[];
}): {
  orders: Partial<Order>[];
  soldTotals: Map<string, number>;
} {
  const { products, pickupPoints, customers } = params;
  const rng = mulberry32(20260626);
  const stockBudgets = new Map<string, number>();
  const soldTotals = new Map<string, number>();
  const saleableProducts = products.filter((product) => (product.stock ?? 0) > 0);

  for (const product of saleableProducts) {
    const budget = Math.max(3, Math.floor((product.stock ?? 0) * 0.4));
    stockBudgets.set(product.id, budget);
  }

  const orders: Partial<Order>[] = [];
  const targetOrders = 72;
  let attempt = 0;

  while (orders.length < targetOrders && attempt < targetOrders * 4) {
    attempt += 1;
    const customer =
      customers.length > 0 && rng() > 0.35
        ? customers[(orders.length + attempt) % customers.length]
        : null;
    const customerName =
      customer?.name ?? pick(rng, demoGuestNames);
    const customerPhone =
      customer?.phone ?? pick(rng, demoGuestPhones);
    const deliveryMethod = rng() > 0.3 ? 'entrega' : 'retirada';
    const itemTarget = 1 + Math.floor(rng() * 3);
    const items: DemoOrderItem[] = [];
    const usedProductIds = new Set<string>();
    let subtotal = 0;
    let total = 0;

    for (let slot = 0; slot < itemTarget; slot += 1) {
      const candidates = saleableProducts.filter((product) => {
        const budget = stockBudgets.get(product.id) ?? 0;
        return budget > 0 && !usedProductIds.has(product.id);
      });
      if (candidates.length === 0) break;

      const product = pick(rng, candidates);
      const maxQty = Math.min(3, stockBudgets.get(product.id) ?? 0);
      const quantity = 1 + Math.floor(rng() * maxQty);
      const unitPrice = product.discountPrice ?? product.price;
      const unitCost = product.cost ?? 0;

      stockBudgets.set(product.id, (stockBudgets.get(product.id) ?? 0) - quantity);
      soldTotals.set(product.id, (soldTotals.get(product.id) ?? 0) + quantity);
      usedProductIds.add(product.id);

      items.push({
        productId: product.id,
        name: product.name,
        variantLabel: null,
        unitPrice,
        unitCost,
        quantity,
      });

      subtotal += product.price * quantity;
      total += unitPrice * quantity;
    }

    if (items.length === 0) continue;

    const giftCard = rng() > 0.65
      ? {
          message: `Com carinho para ${customerName}.`,
          from: 'Flora & Lis',
          to: customerName,
        }
      : null;
    const giftCardFee = giftCard ? 590 : 0;
    const status = demoStatuses[(orders.length + attempt) % demoStatuses.length];
    const accessToken = randomUUID();

    orders.push({
      items,
      subtotal,
      discount: subtotal - total,
      total: total + giftCardFee,
      customerName,
      customerPhone,
      deliveryMethod,
      address:
        deliveryMethod === 'entrega'
          ? buildAddress(orders.length + attempt, customerName)
          : null,
      pickupPoint:
        deliveryMethod === 'retirada'
          ? buildPickupSnapshot(orders.length + attempt, pickupPoints)
          : null,
      giftCard,
      giftCardFee,
      deliveryDate: rng() > 0.4 ? futureIso(1 + ((orders.length + attempt) % 12)) : null,
      paymentMethod: 'pix',
      status,
      accessToken,
      pixCode: `BRCODE-SEED-${accessToken.replace(/-/g, '')}`,
      customerId: customer?.id ? new Types.ObjectId(customer.id) : null,
    });
  }

  return { orders, soldTotals };
}

/**
 * Popula o banco com catálogo amplo, pedidos de demonstração, lotes de estoque,
 * clientes de teste e o admin inicial. Idempotente: limpa as coleções demo e
 * recria os documentos a cada execução.
 *
 * Uso: `pnpm seed`.
 */
async function seed() {
  assertProductionSeedIsExplicit()
  const logger = new Logger('Seed');
  const app = await NestFactory.createApplicationContext(AppModule, {
    // Seeds também são executados manualmente em produção; mantenha os logs
    // de progresso para o operador confirmar quantos documentos foram criados.
    logger: ['log', 'error', 'warn'],
  });

  try {
    const config = app.get(ConfigService);
    const productModel = app.get<Model<ProductDocument>>(
      getModelToken(Product.name),
    );
    const orderModel = app.get<Model<OrderDocument>>(getModelToken(Order.name));
    const eventModel = app.get<Model<EventDocument>>(getModelToken(Event.name));
    const campaignModel = app.get<Model<CampaignDocument>>(
      getModelToken(Campaign.name),
    );
    const adminModel = app.get<Model<AdminUserDocument>>(
      getModelToken(AdminUser.name),
    );
    const lotModel = app.get<Model<StockLotDocument>>(getModelToken(StockLot.name));
    const movementModel = app.get<Model<StockMovementDocument>>(
      getModelToken(StockMovement.name),
    );
    const pickupModel = app.get<Model<PickupPointDocument>>(
      getModelToken(PickupPoint.name),
    );
    const customerModel = app.get<Model<CustomerDocument>>(
      getModelToken(Customer.name),
    );
    const tenantModel = app.get<Model<TenantDocument>>(getModelToken(Tenant.name));

    // Todo o seed roda no contexto do tenant padrão — o plugin de escopo
    // carimba o tenantId em cada documento inserido.
    const defaultSlug = config.get<string>('defaultTenantSlug') ?? 'flora-lis';
    const tenant = await tenantModel.findOneAndUpdate(
      { slug: defaultSlug },
      {
        $setOnInsert: {
          name: config.get<string>('defaultTenantName') ?? 'Flora & Lis',
          slug: defaultSlug,
          plan: 'pro',
          onboardingCompleted: true,
          // Loja padrão nasce publicada (vitrine no ar). Cadastros reais entram
          // em rascunho e publicam pelo gate de go-live.
          goLiveAt: new Date(),
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    enterTenant(tenantStoreOf(tenant));
    logger.log(`Seed no tenant "${tenant.slug}".`);

    await productModel.deleteMany({});
    const products = (await productModel.insertMany([
      ...productSeeds,
      ...extraProductSeeds,
    ])) as DemoProduct[];
    logger.log(`${products.length} produtos inseridos.`);

    await pickupModel.deleteMany({});
    const pickupPoints = (await pickupModel.insertMany(pickupPointSeeds)) as DemoPickupPoint[];
    logger.log(`${pickupPoints.length} pontos de retirada inseridos.`);

    await customerModel.deleteMany({});
    const customerPasswordHash = await bcrypt.hash('cliente123', 10);
    const customers = (await customerModel.insertMany(
      demoCustomerSeeds.map((customer) => ({
        ...customer,
        passwordHash: customerPasswordHash,
      })),
    )) as DemoCustomer[];
    logger.log(`${customers.length} clientes de teste inseridos.`);

    const demoProducts: DemoProduct[] = products.map((product) => ({
      id: product.id,
      _id: product._id,
      name: product.name,
      price: product.price,
      discountPrice: product.discountPrice ?? null,
      cost: product.cost ?? null,
      stock: product.stock ?? 0,
    }));
    const demoPickupPoints: DemoPickupPoint[] = pickupPoints.map((point) => ({
      id: point.id,
      name: point.name,
      street: point.street,
      number: point.number,
      complement: point.complement ?? '',
      neighborhood: point.neighborhood,
      city: point.city,
      state: point.state,
    }));
    const demoCustomers: DemoCustomer[] = customers.map((customer) => ({
      id: customer.id,
      _id: customer._id,
      name: customer.name,
      phone: customer.phone,
    }));

    const { orders, soldTotals } = buildDemoOrders({
      products: demoProducts,
      pickupPoints: demoPickupPoints,
      customers: demoCustomers,
    });

    await orderModel.deleteMany({});
    const insertedOrders = orders.length > 0 ? await orderModel.insertMany(orders) : [];
    logger.log(`${insertedOrders.length} pedidos de demonstração inseridos.`);

    const initialStocks = new Map<string, number>();
    const finalStocks = new Map<string, number>();
    const bulkUpdates = products.map((product) => {
      const initialStock = product.stock ?? 0;
      const sold = soldTotals.get(product.id) ?? 0;
      const finalStock = Math.max(0, initialStock - sold);
      initialStocks.set(product.id, initialStock);
      finalStocks.set(product.id, finalStock);

      return {
        updateOne: {
          filter: { _id: product._id },
          update: { $set: { stock: finalStock } },
        },
      };
    });

    if (bulkUpdates.length > 0) {
      await productModel.bulkWrite(bulkUpdates);
    }
    logger.log('Estoque dos produtos ajustado para refletir os pedidos seed.');

    await lotModel.deleteMany({});
    const lotSeeds = products.flatMap((product, index) => {
      const finalStock = finalStocks.get(product.id) ?? 0;
      if (finalStock <= 0) return [];

      const firstLot = Math.max(1, Math.ceil(finalStock * 0.45));
      const secondLot = finalStock - firstLot;
      const base = {
        productId: product._id,
        productName: product.name,
        cost: product.cost ?? null,
        by: 'sistema',
      };

      return [
        {
          ...base,
          quantity: firstLot,
          initialQuantity: firstLot,
          expiresAt: inDays(2 + (index % 4)),
          note: 'Lote inicial (seed)',
        },
        ...(secondLot > 0
          ? [
              {
                ...base,
                quantity: secondLot,
                initialQuantity: secondLot,
                expiresAt: inDays(18 + (index % 6)),
                note: 'Lote complementar (seed)',
              },
            ]
          : []),
      ];
    });
    if (lotSeeds.length > 0) {
      await lotModel.insertMany(lotSeeds);
    }
    logger.log(`${lotSeeds.length} lotes inseridos.`);

    await movementModel.deleteMany({});
    const movementSeeds = [
      ...products.map((product) => ({
        productId: product._id,
        productName: product.name,
        type: 'entrada' as const,
        delta: product.stock ?? 0,
        resultingStock: product.stock ?? 0,
        note: 'Entrada inicial (seed)',
        by: 'sistema',
        orderId: null,
      })),
      ...products.flatMap((product) => {
        const sold = soldTotals.get(product.id) ?? 0;
        if (sold <= 0) return [];
        return [
          {
            productId: product._id,
            productName: product.name,
            type: 'venda' as const,
            delta: -sold,
            resultingStock: finalStocks.get(product.id) ?? 0,
            note: 'Venda simulada no seed',
            by: 'sistema',
            orderId: null,
          },
        ];
      }),
    ];
    if (movementSeeds.length > 0) {
      await movementModel.insertMany(movementSeeds);
    }
    logger.log(`${movementSeeds.length} movimentações de estoque inseridas.`);

    await eventModel.deleteMany({});
    await eventModel.insertMany(eventSeeds);
    logger.log(`${eventSeeds.length} eventos inseridos.`);

    await campaignModel.deleteMany({});
    const insertedCampaigns = await campaignModel.insertMany(campaignSeeds(products));
    logger.log(
      `${insertedCampaigns.length} campanhas inseridas (ativa, agendada e encerrada).`,
    );

    const email = config.get<string>('seedAdminEmail') as string;
    const existing = await adminModel.findOne({ email });
    if (existing) {
      logger.log(`Admin "${email}" já existe — mantido.`);
    } else {
      const password = config.get<string>('seedAdminPassword') as string;
      const passwordHash = await bcrypt.hash(password, 10);
      await adminModel.create({
        name: 'Lis Andrade',
        email,
        passwordHash,
        role: 'master',
      });
      logger.log(`Admin criado: ${email} (senha definida via SEED_ADMIN_PASSWORD).`);
    }

    logger.log('Seed concluído com sucesso. 🌸');
  } catch (err) {
    new Logger('Seed').error('Falha no seed', err as Error);
    process.exitCode = 1;
  } finally {
    await app.close();
  }
}

void seed();
