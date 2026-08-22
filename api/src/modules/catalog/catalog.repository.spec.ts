import { MongoMemoryServer } from 'mongodb-memory-server';
import { Connection, Model, createConnection } from 'mongoose';
import { runWithTenant } from 'src/common/tenant-context';
import { ProductsRepository } from '../products/products.repository';
import {
  Product,
  ProductDocument,
  ProductSchema,
} from '../products/schemas/product.schema';
import { CollectionProductsRepository } from './collection-products.repository';
import {
  CollectionProduct,
  CollectionProductDocument,
  CollectionProductSchema,
} from './schemas/collection-product.schema';
import {
  Collection,
  CollectionDocument,
  CollectionSchema,
} from './schemas/collection.schema';
import { tenantStoreFixture } from 'src/common/tenant-context.fixture';
/* Subir o Mongo em memória passa dos 5s padrão quando a máquina está ocupada. */
jest.setTimeout(60_000);

const TENANT_A = tenantStoreFixture({
  tenantId: '507f1f77bcf86cd799439011',
  slug: 'a',
  name: 'Loja A',
  plan: 'pro',
});
const TENANT_B = { ...TENANT_A, tenantId: '507f1f77bcf86cd799439012', slug: 'b' };

describe('Catalog repositories', () => {
  let mongod: MongoMemoryServer;
  let connection: Connection;
  let collectionModel: Model<CollectionDocument>;
  let membershipModel: Model<CollectionProductDocument>;
  let memberships: CollectionProductsRepository;
  let productModel: Model<ProductDocument>;
  let products: ProductsRepository;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    connection = await createConnection(mongod.getUri()).asPromise();
    collectionModel = connection.model(
      Collection.name,
      CollectionSchema,
    ) as unknown as Model<CollectionDocument>;
    membershipModel = connection.model(
      CollectionProduct.name,
      CollectionProductSchema,
    ) as unknown as Model<CollectionProductDocument>;
    memberships = new CollectionProductsRepository(membershipModel);
    productModel = connection.model(
      Product.name,
      ProductSchema,
    ) as unknown as Model<ProductDocument>;
    products = new ProductsRepository(productModel);
    await Promise.all([
      collectionModel.init(),
      membershipModel.init(),
      productModel.init(),
    ]);
  });

  afterAll(async () => {
    await connection.close();
    await mongod.stop();
  });

  beforeEach(async () => {
    await Promise.all([
      collectionModel.collection.deleteMany({}),
      membershipModel.collection.deleteMany({}),
      productModel.collection.deleteMany({}),
    ]);
  });

  it('mantém ordem posicional e não vaza memberships entre tenants', async () => {
    const collectionId = '507f1f77bcf86cd799439020';
    const a = [
      '507f1f77bcf86cd799439021',
      '507f1f77bcf86cd799439022',
    ];
    const b = ['507f1f77bcf86cd799439023'];
    await runWithTenant(TENANT_A, () => memberships.replace(collectionId, a));
    await runWithTenant(TENANT_B, () => memberships.replace(collectionId, b));

    await expect(
      runWithTenant(TENANT_A, () => memberships.findProductIds(collectionId)),
    ).resolves.toEqual(a);
    await expect(
      runWithTenant(TENANT_B, () => memberships.findProductIds(collectionId)),
    ).resolves.toEqual(b);
  });

  it('calcula visibilidade sem cron nas bordas da janela', async () => {
    const now = jest
      .spyOn(Date, 'now')
      .mockReturnValue(new Date('2026-05-10T12:00:00.000Z').getTime());
    await runWithTenant(TENANT_A, async () => {
      const visible = await collectionModel.create({
        name: 'Mães',
        slug: 'maes',
        isActive: true,
        startsAt: new Date('2026-05-01T00:00:00.000Z'),
        endsAt: new Date('2026-05-11T00:00:00.000Z'),
      });
      const ended = await collectionModel.create({
        name: 'Páscoa',
        slug: 'pascoa',
        isActive: true,
        endsAt: new Date('2026-04-01T00:00:00.000Z'),
      });
      expect(visible.isVisibleNow).toBe(true);
      expect(visible.state).toBe('active');
      expect(ended.isVisibleNow).toBe(false);
      expect(ended.state).toBe('ended');
    });
    now.mockRestore();
  });

  it('pagina produtos na ordem curada da collection', async () => {
    await runWithTenant(TENANT_A, async () => {
      const base = {
        shortDescription: 'Descrição curta válida.',
        description: 'Descrição completa válida.',
        category: 'buques' as const,
        price: 1000,
        images: ['/produto.png'],
        stock: 1,
        lowStockThreshold: 1,
        isActive: true,
        isFeatured: false,
        variants: [],
      };
      const first = await productModel.create({
        ...base,
        slug: 'primeiro',
        name: 'Primeiro',
      });
      const second = await productModel.create({
        ...base,
        slug: 'segundo',
        name: 'Segundo',
      });

      const result = await products.findAllPaginated(
        {
          onlyActive: true,
          orderedProductIds: [second.id, first.id],
        },
        1,
        12,
      );

      expect(result.items.map((product) => product.id)).toEqual([
        second.id,
        first.id,
      ]);
    });
  });
});
