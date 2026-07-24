import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import * as bcrypt from 'bcryptjs';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';

let mongod: MongoMemoryServer;

/**
 * LGPD: exportação/exclusão de titular e cascata de exclusão de tenant.
 * Suite separada do app.e2e para não inflar ainda mais o arquivo principal.
 */
describe('LGPD (e2e)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let adminToken: string;
  let superAdminToken: string;
  let defaultTenantStore: {
    tenantId: string;
    slug: string;
    name: string;
    plan: string;
  };
  let orderModel: Model<any>;
  let customerModel: Model<any>;
  let registrationModel: Model<any>;
  let tenantModel: Model<any>;
  let adminModel: Model<any>;
  let runWithTenant: <T>(
    store: typeof defaultTenantStore,
    fn: () => Promise<T>,
  ) => Promise<T>;

  /** Pedido mínimo válido para inserção direta (retirada, sem pagamento). */
  const baseOrder = (overrides: Record<string, unknown>) => ({
    items: [
      { productId: 'p1', name: 'Rosa', variantLabel: null, unitPrice: 5000, unitCost: 0, quantity: 1 },
    ],
    subtotal: 5000,
    discount: 0,
    total: 5000,
    deliveryMethod: 'retirada',
    pickupPoint: { pointId: 'pp1', name: 'Loja', address: 'Rua A, 1' },
    accessToken: `token-${Math.random().toString(36).slice(2)}`,
    ...overrides,
  });

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongod.getUri();
    process.env.AUTH_SECRET = 'segredo-de-teste-com-mais-de-32-caracteres!';
    process.env.NODE_ENV = 'test';
    process.env.TWO_FACTOR_ENABLED = 'false';

    const { AppModule } = await import('../src/app.module');
    const { AdminUser } = await import('../src/modules/users/schemas/admin-user.schema');
    const { Tenant } = await import('../src/modules/tenants/schemas/tenant.schema');
    const { Order } = await import('../src/modules/orders/schemas/order.schema');
    const { Customer } = await import('../src/modules/customers/schemas/customer.schema');
    const { Registration } = await import('../src/modules/events/schemas/registration.schema');
    const tenantContext = await import('../src/common/tenant-context');
    const { configureApiRouting } = await import('../src/common/api-contract');

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    configureApiRouting(app);
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await app.init();
    http = request(app.getHttpServer());

    runWithTenant = tenantContext.runWithTenant;
    tenantModel = app.get<Model<any>>(getModelToken(Tenant.name));
    adminModel = app.get<Model<any>>(getModelToken(AdminUser.name));
    orderModel = app.get<Model<any>>(getModelToken(Order.name));
    customerModel = app.get<Model<any>>(getModelToken(Customer.name));
    registrationModel = app.get<Model<any>>(getModelToken(Registration.name));

    const tenant = await tenantModel.findOne({}).exec();
    defaultTenantStore = {
      tenantId: String(tenant._id),
      slug: tenant.slug as string,
      name: tenant.name as string,
      plan: tenant.plan as string,
    };

    await runWithTenant(defaultTenantStore, async () => {
      await adminModel.create({
        name: 'Admin',
        email: 'admin@floraelis.com.br',
        passwordHash: await bcrypt.hash('flora2026', 10),
        role: 'master',
      });
      await adminModel.create({
        name: 'Super Admin',
        email: 'superadmin@floraelis.com.br',
        passwordHash: await bcrypt.hash('superflora2026', 10),
        role: 'superadmin',
      });
    });

    adminToken = (
      await http
        .post('/api/auth/admin/login')
        .send({ email: 'admin@floraelis.com.br', password: 'flora2026' })
    ).body.accessToken;
    superAdminToken = (
      await http.post('/api/auth/admin/login').send({
        email: 'superadmin@floraelis.com.br',
        password: 'superflora2026',
      })
    ).body.accessToken;
  });

  afterAll(async () => {
    await app.close();
    await mongod.stop();
  });

  describe('titular com conta (self-service)', () => {
    let customerToken: string;
    let customerId: string;
    let pendingOrderId: string;

    beforeAll(async () => {
      const reg = await http
        .post('/api/auth/register')
        .send({
          name: 'Maria Titular',
          email: 'maria@example.com',
          password: 'senhaForte123',
        })
        .expect(201);
      customerToken = reg.body.accessToken;
      customerId = reg.body.user.id;

      await runWithTenant(defaultTenantStore, async () => {
        // Pedido entregue vinculado à conta + pedido convidado com o mesmo
        // e-mail + pedido ainda em aberto (bloqueia a exclusão).
        await orderModel.create(
          baseOrder({
            customerName: 'Maria Titular',
            customerPhone: '(11) 91111-1111',
            customerEmail: 'maria@example.com',
            customerId: new Types.ObjectId(customerId),
            status: 'entregue',
          }),
        );
        await orderModel.create(
          baseOrder({
            customerName: 'Maria Titular',
            customerPhone: '(11) 91111-1111',
            customerEmail: 'maria@example.com',
            status: 'entregue',
          }),
        );
        const pending = await orderModel.create(
          baseOrder({
            customerName: 'Maria Titular',
            customerPhone: '(11) 91111-1111',
            customerEmail: 'maria@example.com',
            customerId: new Types.ObjectId(customerId),
            status: 'pendente',
          }),
        );
        pendingOrderId = String(pending._id);

        await registrationModel.create({
          eventId: new Types.ObjectId(),
          name: 'Maria Titular',
          phone: '(11) 91111-1111',
          email: 'maria@example.com',
        });
      });
    });

    it('exporta conta, pedidos (conta + convidado) e inscrições', async () => {
      const res = await http
        .get('/api/privacy/me/export')
        .set('Authorization', `Bearer ${customerToken}`)
        .expect(200);
      expect(res.body.account.email).toBe('maria@example.com');
      expect(res.body.orders).toHaveLength(3);
      expect(res.body.eventRegistrations).toHaveLength(1);
      expect(res.body.orders[0]).toHaveProperty('total', 5000);
    });

    it('bloqueia exclusão com pedido em andamento', async () => {
      const res = await http
        .post('/api/privacy/me/erase')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ password: 'senhaForte123' })
        .expect(409);
      expect(res.body.error).toContain('pedido(s) em andamento');
    });

    it('exige a senha correta para excluir', async () => {
      await runWithTenant(defaultTenantStore, async () => {
        await orderModel.updateOne(
          { _id: new Types.ObjectId(pendingOrderId) },
          { $set: { status: 'entregue' } },
        );
      });
      await http
        .post('/api/privacy/me/erase')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ password: 'senha-errada' })
        .expect(401);
    });

    it('anonimiza pedidos, remove inscrições e apaga a conta', async () => {
      const res = await http
        .post('/api/privacy/me/erase')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ password: 'senhaForte123' })
        .expect(200);
      expect(res.body).toMatchObject({
        ordersAnonymized: 3,
        registrationsDeleted: 1,
        accountDeleted: true,
      });

      await runWithTenant(defaultTenantStore, async () => {
        const orders = await orderModel
          .find({ privacyErasedAt: { $ne: null } })
          .lean()
          .exec();
        expect(orders).toHaveLength(3);
        for (const order of orders) {
          expect(order.customerName).toBe('Titular removido (LGPD)');
          expect(order.customerEmail).toBeNull();
          expect(order.customerPhone).toBe('');
          expect(order.customerId).toBeNull();
          // O registro financeiro permanece.
          expect(order.total).toBe(5000);
          expect(order.items).toHaveLength(1);
        }
        expect(
          await customerModel.countDocuments({ email: 'maria@example.com' }),
        ).toBe(0);
        expect(
          await registrationModel.countDocuments({
            email: 'maria@example.com',
          }),
        ).toBe(0);
      });

      // Conta apagada: o login para de funcionar.
      await http
        .post('/api/auth/login')
        .send({ email: 'maria@example.com', password: 'senhaForte123' })
        .expect(401);
    });
  });

  describe('titular convidado (via painel, master)', () => {
    beforeAll(async () => {
      await runWithTenant(defaultTenantStore, async () => {
        await orderModel.create(
          baseOrder({
            customerName: 'Convidado Silva',
            customerPhone: '(11) 92222-2222',
            customerEmail: 'convidado@example.com',
            status: 'entregue',
          }),
        );
      });
    });

    it('exige e-mail ou telefone', async () => {
      await http
        .post('/api/privacy/subjects/export')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({})
        .expect(400);
    });

    it('cliente não acessa as rotas de painel', async () => {
      const reg = await http
        .post('/api/auth/register')
        .send({
          name: 'Outro Cliente',
          email: 'outro@example.com',
          password: 'senhaForte123',
        })
        .expect(201);
      await http
        .post('/api/privacy/subjects/export')
        .set('Authorization', `Bearer ${reg.body.accessToken}`)
        .send({ email: 'convidado@example.com' })
        .expect(403);
    });

    it('exporta e anonimiza um convidado por e-mail', async () => {
      const exported = await http
        .post('/api/privacy/subjects/export')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ email: 'convidado@example.com' })
        .expect(200);
      expect(exported.body.account).toBeNull();
      expect(exported.body.orders).toHaveLength(1);
      expect(exported.body.orders[0].customerName).toBe('Convidado Silva');

      const erased = await http
        .post('/api/privacy/subjects/erase')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ email: 'convidado@example.com' })
        .expect(200);
      expect(erased.body).toMatchObject({
        ordersAnonymized: 1,
        accountDeleted: false,
      });

      await runWithTenant(defaultTenantStore, async () => {
        expect(
          await orderModel.countDocuments({
            customerEmail: 'convidado@example.com',
          }),
        ).toBe(0);
      });
    });
  });

  describe('cascata de exclusão de tenant (superadmin)', () => {
    let purgeTenantId: string;
    const purgeStore = {
      tenantId: '',
      slug: 'loja-purga',
      name: 'Loja Purga',
      plan: 'free',
    };

    beforeAll(async () => {
      const signup = await http
        .post('/api/tenants/signup')
        .send({
          storeName: 'Loja Purga',
          slug: 'loja-purga',
          adminName: 'Dona Purga',
          email: 'dona@purga.example',
          password: 'senhaForte123',
        })
        .expect(201);
      purgeTenantId = signup.body.tenant.id;
      purgeStore.tenantId = purgeTenantId;

      await runWithTenant(purgeStore, async () => {
        await customerModel.create({
          name: 'Cliente da Purga',
          email: 'cliente@purga.example',
          passwordHash: await bcrypt.hash('senhaForte123', 10),
        });
        await orderModel.create(
          baseOrder({
            customerName: 'Cliente da Purga',
            customerPhone: '(11) 93333-3333',
            status: 'entregue',
          }),
        );
      });
    });

    it('master de loja não pode excluir tenant', async () => {
      await http
        .delete(`/api/tenants/${purgeTenantId}?confirm=loja-purga`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(403);
    });

    it('recusa excluir loja ativa', async () => {
      const res = await http
        .delete(`/api/tenants/${purgeTenantId}?confirm=loja-purga`)
        .set('Authorization', `Bearer ${superAdminToken}`)
        .expect(409);
      expect(res.body.error).toContain('Suspenda a loja');
    });

    it('recusa confirmação com slug errado', async () => {
      await http
        .patch(`/api/tenants/${purgeTenantId}`)
        .set('Authorization', `Bearer ${superAdminToken}`)
        .send({ status: 'suspended' })
        .expect(200);
      await http
        .delete(`/api/tenants/${purgeTenantId}?confirm=outra-loja`)
        .set('Authorization', `Bearer ${superAdminToken}`)
        .expect(409);
    });

    it('exclui a loja e todos os dados escopados', async () => {
      const res = await http
        .delete(`/api/tenants/${purgeTenantId}?confirm=loja-purga`)
        .set('Authorization', `Bearer ${superAdminToken}`)
        .expect(200);
      expect(res.body.slug).toBe('loja-purga');
      expect(res.body.deleted.orders).toBe(1);
      expect(res.body.deleted.customers).toBe(1);
      expect(res.body.deleted.adminusers).toBeGreaterThanOrEqual(1);

      expect(await tenantModel.findById(purgeTenantId).exec()).toBeNull();
      const tenantObjectId = new Types.ObjectId(purgeTenantId);
      for (const model of [orderModel, customerModel, adminModel]) {
        expect(
          await model
            .countDocuments({ tenantId: tenantObjectId })
            .setOptions({ skipTenantScope: true }),
        ).toBe(0);
      }

      // A loja padrão continua intacta.
      expect(
        await tenantModel.findById(defaultTenantStore.tenantId).exec(),
      ).not.toBeNull();
    });
  });
});
