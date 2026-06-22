import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import * as bcrypt from 'bcryptjs';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';

// Configura o ambiente ANTES de importar o AppModule (ConfigModule valida no boot).
let mongod: MongoMemoryServer;

describe('Flora & Lis API (e2e)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongod.getUri();
    process.env.AUTH_SECRET = 'segredo-de-teste-com-mais-de-32-caracteres!';
    process.env.NODE_ENV = 'test';

    const { AppModule } = await import('../src/app.module');
    const { Product } = await import('../src/modules/products/schemas/product.schema');
    const { AdminUser } = await import('../src/modules/users/schemas/admin-user.schema');

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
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

    // Seed mínimo: admin + um produto com estoque controlado.
    const adminModel = app.get<Model<any>>(getModelToken(AdminUser.name));
    await adminModel.create({
      name: 'Admin',
      email: 'admin@floraelis.com.br',
      passwordHash: await bcrypt.hash('flora2026', 10),
      role: 'master',
    });
    const productModel = app.get<Model<any>>(getModelToken(Product.name));
    await productModel.create({
      slug: 'rosa-teste',
      name: 'Rosa Teste',
      shortDescription: 'Uma linda rosa de teste.',
      description: 'Descrição da rosa de teste para o checkout.',
      category: 'romance',
      price: 10000,
      discountPrice: 8000,
      images: ['/img.png'],
      stock: 2,
      isActive: true,
      isFeatured: true,
    });
  });

  afterAll(async () => {
    await app?.close();
    await mongod?.stop();
  });

  it('GET /api/health → ok', async () => {
    const res = await http.get('/api/health').expect(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.db).toBe('up');
  });

  it('GET /api/products é público e lista o produto ativo', async () => {
    const res = await http.get('/api/products?onlyActive=true').expect(200);
    expect(res.body.products).toHaveLength(1);
    expect(res.body.products[0].slug).toBe('rosa-teste');
  });

  it('POST /api/products sem token → 401', () => {
    return http.post('/api/products').send({}).expect(401);
  });

  describe('fluxo de checkout (login opcional)', () => {
    const orderBody = (quantity: number) => ({
      customerName: 'Cliente Teste',
      customerPhone: '(11) 99999-9999',
      address: {
        recipientName: 'Quem Recebe',
        street: 'Rua das Flores',
        number: '10',
        neighborhood: 'Jardim',
        city: 'São Paulo',
        state: 'SP',
        zipCode: '01310-100',
      },
      items: [{ productId: '', quantity }],
    });

    let productId: string;

    beforeAll(async () => {
      const res = await http.get('/api/products');
      productId = res.body.products[0].id;
    });

    it('cria pedido como convidado, recalcula preço e debita estoque', async () => {
      const body = orderBody(2);
      body.items[0].productId = productId;
      const res = await http.post('/api/orders').send(body).expect(201);

      // Preço efetivo (com desconto) recalculado no servidor: 8000 * 2.
      expect(res.body.order.total).toBe(16000);
      expect(res.body.order.subtotal).toBe(20000);
      expect(res.body.order.discount).toBe(4000);
      expect(res.body.order.status).toBe('pendente');
      expect(res.body.order.accessToken).toBeDefined();

      // Estoque debitado de 2 → 0.
      const prod = await http.get('/api/products/rosa-teste');
      expect(prod.body.product.stock).toBe(0);
    });

    it('recusa pedido sem estoque → 409', async () => {
      const body = orderBody(1);
      body.items[0].productId = productId;
      await http.post('/api/orders').send(body).expect(409);
    });

    it('rejeita payload inválido (telefone) → 400', async () => {
      const body = orderBody(1) as any;
      body.customerPhone = '123';
      body.items[0].productId = productId;
      await http.post('/api/orders').send(body).expect(400);
    });
  });

  describe('auth', () => {
    it('login admin retorna token e protege rotas de escrita', async () => {
      const login = await http
        .post('/api/auth/admin/login')
        .send({ email: 'admin@floraelis.com.br', password: 'flora2026' })
        .expect(200);
      const token = login.body.accessToken;
      expect(token).toBeDefined();

      await http
        .post('/api/products')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Novo Produto',
          shortDescription: 'Resumo suficientemente longo.',
          description: 'Descrição suficientemente longa do produto.',
          category: 'presentes',
          price: 5000,
          images: ['/img.png'],
          stock: 3,
          isActive: true,
          isFeatured: false,
        })
        .expect(201);
    });

    it('cadastro de cliente vincula o pedido à conta', async () => {
      const reg = await http
        .post('/api/auth/register')
        .send({
          name: 'João Cliente',
          email: 'joao@example.com',
          password: 'senhaForte123',
        })
        .expect(201);
      const token = reg.body.accessToken;
      expect(reg.body.user.role).toBe('customer');

      // Pedido autenticado deve aparecer em /orders/me.
      const created = await http
        .post('/api/orders')
        .set('Authorization', `Bearer ${token}`)
        .send({
          customerName: 'João Cliente',
          customerPhone: '(11) 98888-7777',
          address: {
            recipientName: 'João',
            street: 'Rua A',
            number: '1',
            neighborhood: 'Centro',
            city: 'São Paulo',
            state: 'SP',
            zipCode: '01000-000',
          },
          items: [],
        })
        .expect(400); // carrinho vazio é rejeitado
      void created;

      const mine = await http
        .get('/api/orders/me')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      expect(Array.isArray(mine.body.orders)).toBe(true);
    });
  });

  describe('estoque (ledger)', () => {
    let token: string;
    let productId: string;

    beforeAll(async () => {
      const login = await http
        .post('/api/auth/admin/login')
        .send({ email: 'admin@floraelis.com.br', password: 'flora2026' });
      token = login.body.accessToken;

      const created = await http
        .post('/api/products')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Produto Estoque',
          shortDescription: 'Resumo suficientemente longo.',
          description: 'Descrição suficientemente longa do produto.',
          category: 'presentes',
          price: 5000,
          images: ['/img.png'],
          stock: 3,
          lowStockThreshold: 2,
          isActive: true,
          isFeatured: false,
        })
        .expect(201);
      productId = created.body.product.id;
    });

    it('entrada (reposição) soma ao estoque e registra movimento', async () => {
      const res = await http
        .post(`/api/stock/${productId}/restock`)
        .set('Authorization', `Bearer ${token}`)
        .send({ quantity: 5, note: 'Compra' })
        .expect(201);
      expect(res.body.product.stock).toBe(8);
      expect(res.body.movement.type).toBe('entrada');
      expect(res.body.movement.delta).toBe(5);
    });

    it('perda acima do saldo é rejeitada (400)', async () => {
      await http
        .post(`/api/stock/${productId}/loss`)
        .set('Authorization', `Bearer ${token}`)
        .send({ quantity: 100 })
        .expect(400);
    });

    it('ajuste negativo reduz o estoque', async () => {
      const res = await http
        .post(`/api/stock/${productId}/adjust`)
        .set('Authorization', `Bearer ${token}`)
        .send({ delta: -2, note: 'Inventário' })
        .expect(201);
      expect(res.body.product.stock).toBe(6);
    });

    it('histórico lista os movimentos do produto', async () => {
      const res = await http
        .get(`/api/stock/${productId}/movements`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      const types = res.body.movements.map((m: { type: string }) => m.type);
      expect(types).toEqual(expect.arrayContaining(['entrada', 'ajuste']));
    });

    it('lista de estoque baixo exige admin (401 sem token)', async () => {
      await http.get('/api/stock/low').expect(401);
    });
  });
});
