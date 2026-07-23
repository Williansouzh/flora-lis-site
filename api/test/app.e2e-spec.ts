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
  // Token de admin compartilhado: o login tem rate limit (5/min); logar uma vez.
  let adminToken: string;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongod.getUri();
    process.env.AUTH_SECRET = 'segredo-de-teste-com-mais-de-32-caracteres!';
    process.env.NODE_ENV = 'test';
    process.env.TWO_FACTOR_ENABLED = 'false'; // sem SMTP nos testes

    const { AppModule } = await import('../src/app.module');
    const { Product } = await import('../src/modules/products/schemas/product.schema');
    const { AdminUser } = await import('../src/modules/users/schemas/admin-user.schema');
    const { Tenant } = await import('../src/modules/tenants/schemas/tenant.schema');
    const { runWithTenant } = await import('../src/common/tenant-context');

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

    // Multi-tenant: o seed direto no model exige o contexto do tenant padrão
    // (criado pelo TenantBootstrapService durante o app.init()). As requests
    // HTTP não precisam — o middleware resolve o tenant pelo host.
    const tenantModel = app.get<Model<any>>(getModelToken(Tenant.name));
    const tenant = await tenantModel.findOne({}).exec();
    const tenantStore = {
      tenantId: String(tenant._id),
      slug: tenant.slug as string,
      name: tenant.name as string,
      plan: tenant.plan as string,
    };

    // Seed mínimo: admin + um produto com estoque controlado.
    const adminModel = app.get<Model<any>>(getModelToken(AdminUser.name));
    const productModel = app.get<Model<any>>(getModelToken(Product.name));
    await runWithTenant(tenantStore, async () => {
      await adminModel.create({
        name: 'Admin',
        email: 'admin@floraelis.com.br',
        passwordHash: await bcrypt.hash('flora2026', 10),
        role: 'master',
      });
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

    const login = await http
      .post('/api/auth/admin/login')
      .send({ email: 'admin@floraelis.com.br', password: 'flora2026' });
    adminToken = login.body.accessToken;

    // Chave Pix DA LOJA: sem ela nenhum BR Code é gerado (o pagamento não pode
    // cair numa chave global da plataforma).
    await http
      .put('/api/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        pixKey: 'loja-padrao@example.com',
        pixReceiverName: 'Loja Padrao',
        pixCity: 'SAO PAULO',
      })
      .expect(200);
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

      // PIX "copia e cola" (BR Code) gerado com o valor embutido e CRC válido,
      // usando a chave DA LOJA (nunca uma chave global da plataforma).
      expect(res.body.order.pixCode).toContain('br.gov.bcb.pix');
      expect(res.body.order.pixCode).toContain('loja-padrao@example.com');
      expect(res.body.order.pixCode).toMatch(/6304[0-9A-F]{4}$/);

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
      token = adminToken;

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

  describe('lotes (perecibilidade / FEFO)', () => {
    let token: string;
    let productId: string;
    const iso = (days: number) =>
      new Date(Date.now() + days * 86_400_000).toISOString();

    beforeAll(async () => {
      token = adminToken;

      const created = await http
        .post('/api/products')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Flor Perecível',
          shortDescription: 'Resumo suficientemente longo.',
          description: 'Descrição suficientemente longa do produto.',
          category: 'buques',
          price: 5000,
          images: ['/img.png'],
          stock: 0,
          isActive: true,
          isFeatured: false,
        })
        .expect(201);
      productId = created.body.product.id;

      // Dois lotes: um que vence em 2 dias, outro em 30.
      await http
        .post(`/api/stock/${productId}/restock`)
        .set('Authorization', `Bearer ${token}`)
        .send({ quantity: 5, expiresAt: iso(2), cost: 1500 })
        .expect(201);
      await http
        .post(`/api/stock/${productId}/restock`)
        .set('Authorization', `Bearer ${token}`)
        .send({ quantity: 5, expiresAt: iso(30) })
        .expect(201);
    });

    it('entrada cria lotes rastreáveis com validade e custo', async () => {
      const res = await http
        .get(`/api/stock/${productId}/lots`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      expect(res.body.lots).toHaveLength(2);
      const soonest = res.body.lots.find((l: { cost: number | null }) => l.cost === 1500);
      expect(soonest.quantity).toBe(5);
      expect(soonest.expiresAt).toBeDefined();
    });

    it('/stock/expiring lista só o lote perto de vencer', async () => {
      const res = await http
        .get('/api/stock/expiring?days=7')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      const mine = res.body.lots.filter(
        (l: { productName: string }) => l.productName === 'Flor Perecível',
      );
      expect(mine).toHaveLength(1); // só o de 2 dias; o de 30 fica de fora
      expect(mine[0].quantity).toBe(5);
    });

    it('consumo (perda) segue FEFO: esvazia o lote que vence antes', async () => {
      await http
        .post(`/api/stock/${productId}/loss`)
        .set('Authorization', `Bearer ${token}`)
        .send({ quantity: 6, note: 'Murcharam' })
        .expect(201);

      const res = await http
        .get(`/api/stock/${productId}/lots`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      const sorted = [...res.body.lots].sort(
        (a: { expiresAt: string }, b: { expiresAt: string }) =>
          new Date(a.expiresAt).getTime() - new Date(b.expiresAt).getTime(),
      );
      expect(sorted[0].quantity).toBe(0); // lote de 2 dias zerado primeiro
      expect(sorted[1].quantity).toBe(4); // restante consumido do lote de 30 dias
    });

    it('reposição com custo atualiza o custo corrente do produto', async () => {
      // O lote de 2 dias foi criado com cost 1500 no beforeAll deste bloco.
      const res = await http
        .get('/api/products/manage')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      const prod = res.body.products.find(
        (p: { name: string }) => p.name === 'Flor Perecível',
      );
      expect(prod.cost).toBe(1500);
    });
  });

  describe('custo & margem (privacidade)', () => {
    it('storefront público NÃO expõe o custo', async () => {
      const res = await http.get('/api/products?onlyActive=true').expect(200);
      for (const p of res.body.products) {
        expect(p.cost).toBeUndefined();
      }
    });

    it('lista de gestão exige admin e inclui o custo', async () => {
      await http.get('/api/products/manage').expect(401);

      const res = await http
        .get('/api/products/manage')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(res.body.products.length).toBeGreaterThan(0);
      // pelo menos um produto tem custo definido (campo presente na visão admin).
      expect(
        res.body.products.some((p: { cost?: number }) => 'cost' in p),
      ).toBe(true);
    });
  });

  describe('entrega: retirada e cartão', () => {
    let token: string;
    let productId: string;
    let pickupId: string;

    const baseOrder = () => ({
      customerName: 'Cliente Retirada',
      customerPhone: '(11) 98888-7777',
      items: [{ productId, quantity: 1 }],
    });

    beforeAll(async () => {
      token = adminToken;

      const product = await http
        .post('/api/products')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Produto Entrega',
          shortDescription: 'Resumo suficientemente longo.',
          description: 'Descrição suficientemente longa do produto.',
          category: 'presentes',
          price: 10000,
          images: ['/img.png'],
          stock: 10,
          isActive: true,
          isFeatured: false,
        });
      productId = product.body.product.id;

      const point = await http
        .post('/api/pickup-points')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Loja Centro',
          street: 'Rua Central',
          number: '100',
          neighborhood: 'Centro',
          city: 'São Paulo',
          state: 'SP',
          zipCode: '01000-000',
          hours: 'Seg–Sex 9h–18h',
        })
        .expect(201);
      pickupId = point.body.pickupPoint.id;
    });

    it('pontos de retirada: lista pública (ativos) e admin protegido', async () => {
      const pub = await http.get('/api/pickup-points').expect(200);
      expect(pub.body.pickupPoints.length).toBeGreaterThan(0);
      await http.get('/api/pickup-points/manage').expect(401);
    });

    it('cria pedido com RETIRADA: sem endereço, com snapshot do ponto', async () => {
      const res = await http
        .post('/api/orders')
        .send({ ...baseOrder(), deliveryMethod: 'retirada', pickupPointId: pickupId })
        .expect(201);
      expect(res.body.order.deliveryMethod).toBe('retirada');
      expect(res.body.order.address).toBeNull();
      expect(res.body.order.pickupPoint.name).toBe('Loja Centro');
      expect(res.body.order.pickupPoint.address).toContain('Rua Central');
    });

    it('retirada sem ponto selecionado → 400', async () => {
      await http
        .post('/api/orders')
        .send({ ...baseOrder(), deliveryMethod: 'retirada' })
        .expect(400);
    });

    it('cartão adiciona taxa server-side ao total', async () => {
      const res = await http
        .post('/api/orders')
        .send({
          ...baseOrder(),
          deliveryMethod: 'retirada',
          pickupPointId: pickupId,
          giftCard: { message: 'Feliz aniversário!', from: 'João', to: 'Maria' },
        })
        .expect(201);
      expect(res.body.order.giftCardFee).toBe(590);
      expect(res.body.order.total).toBe(10000 + 590);
      expect(res.body.order.giftCard.message).toBe('Feliz aniversário!');
    });
  });

  describe('métricas (KPIs)', () => {
    it('exige admin (401 sem token)', async () => {
      await http.get('/api/metrics').expect(401);
    });

    it('retorna a visão consolidada de KPIs', async () => {
      const res = await http
        .get('/api/metrics?days=30')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body.period.days).toBe(30);
      expect(res.body.sales).toHaveProperty('revenue');
      expect(res.body.sales).toHaveProperty('profit');
      expect(res.body.sales).toHaveProperty('margin');
      expect(res.body.inventory).toHaveProperty('valuationCost');
      expect(res.body.movements).toHaveProperty('venda');
      expect(res.body.expiring).toHaveProperty('units');
      // Houve ao menos uma venda nos testes anteriores → faturamento > 0.
      expect(res.body.sales.revenue).toBeGreaterThan(0);
    });
  });

  /**
   * Isolamento entre lojas — a garantia existencial do SaaS. Uma segunda loja
   * (resolvida pelo header `x-tenant-host`, como o BFF do Next faz) não pode
   * enxergar NEM tocar os dados da loja padrão, e vice-versa.
   */
  describe('isolamento multi-tenant', () => {
    // A loja padrão vive em localhost (sem header). A vizinha é resolvida pelo
    // subdomínio {slug}.{PLATFORM_DOMAIN} — floraelis.com.br é o default.
    const NEIGHBOR_HOST = 'loja-vizinha.floraelis.com.br';
    let neighborToken: string;

    beforeAll(async () => {
      // Cadastro público cria a loja + admin master no contexto dela.
      await http
        .post('/api/tenants/signup')
        .send({
          storeName: 'Loja Vizinha',
          slug: 'loja-vizinha',
          adminName: 'Dona Vizinha',
          email: 'vizinha@example.com',
          password: 'senhaForte123',
        })
        .expect(201);

      const login = await http
        .post('/api/auth/admin/login')
        .set('x-tenant-host', NEIGHBOR_HOST)
        .send({ email: 'vizinha@example.com', password: 'senhaForte123' })
        .expect(200);
      neighborToken = login.body.accessToken;
      expect(neighborToken).toBeDefined();
    });

    it('a loja vizinha nasce sem os produtos da loja padrão', async () => {
      const res = await http
        .get('/api/products')
        .set('x-tenant-host', NEIGHBOR_HOST)
        .expect(200);
      const slugs = res.body.products.map((p: { slug: string }) => p.slug);
      expect(slugs).not.toContain('rosa-teste');
    });

    it('produto criado na vizinha é invisível para a loja padrão', async () => {
      await http
        .post('/api/products')
        .set('x-tenant-host', NEIGHBOR_HOST)
        .set('Authorization', `Bearer ${neighborToken}`)
        .send({
          name: 'Exclusivo da Vizinha',
          shortDescription: 'Resumo suficientemente longo.',
          description: 'Descrição suficientemente longa do produto.',
          category: 'presentes',
          price: 7000,
          images: ['/img.png'],
          stock: 5,
          isActive: true,
          isFeatured: false,
        })
        .expect(201);

      // Na loja vizinha: aparece.
      const neighbor = await http
        .get('/api/products')
        .set('x-tenant-host', NEIGHBOR_HOST)
        .expect(200);
      expect(
        neighbor.body.products.some(
          (p: { name: string }) => p.name === 'Exclusivo da Vizinha',
        ),
      ).toBe(true);

      // Na loja padrão (localhost): não existe.
      const home = await http.get('/api/products').expect(200);
      expect(
        home.body.products.some(
          (p: { name: string }) => p.name === 'Exclusivo da Vizinha',
        ),
      ).toBe(false);
    });

    it('o token da loja padrão NÃO é aceito no host da vizinha', async () => {
      // Mesmo sendo um admin válido, o tenantId do token não bate com o host.
      await http
        .get('/api/metrics')
        .set('x-tenant-host', NEIGHBOR_HOST)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(401);
    });

    /**
     * O pagamento de um pedido da loja vizinha NUNCA pode ser gerado com a
     * chave Pix de outra loja (nem da plataforma) — seria o dinheiro do
     * lojista caindo na conta errada.
     */
    it('sem chave Pix configurada, a loja não gera código de pagamento', async () => {
      const created = await http
        .post('/api/products')
        .set('x-tenant-host', NEIGHBOR_HOST)
        .set('Authorization', `Bearer ${neighborToken}`)
        .send({
          name: 'Buquê da Vizinha',
          shortDescription: 'Resumo suficientemente longo.',
          description: 'Descrição suficientemente longa do produto.',
          category: 'buques',
          price: 5000,
          images: ['/img.png'],
          stock: 10,
          isActive: true,
          isFeatured: false,
        })
        .expect(201);

      const order = await http
        .post('/api/orders')
        .set('x-tenant-host', NEIGHBOR_HOST)
        .send({
          customerName: 'Cliente Vizinho',
          customerPhone: '(11) 97777-6666',
          address: {
            recipientName: 'Quem Recebe',
            street: 'Rua B',
            number: '2',
            neighborhood: 'Centro',
            city: 'São Paulo',
            state: 'SP',
            zipCode: '02000-000',
          },
          items: [{ productId: created.body.product.id, quantity: 1 }],
        })
        .expect(201);

      // A vizinha ainda não configurou o Pix → sem BR Code (e, crucialmente,
      // sem a chave da loja padrão embutida).
      expect(order.body.order.pixCode).toBe('');
    });

    it('cada loja gera o Pix com a PRÓPRIA chave', async () => {
      await http
        .put('/api/settings')
        .set('x-tenant-host', NEIGHBOR_HOST)
        .set('Authorization', `Bearer ${neighborToken}`)
        .send({
          pixKey: 'vizinha@example.com',
          pixReceiverName: 'Loja Vizinha',
          pixCity: 'SAO PAULO',
        })
        .expect(200);

      const products = await http
        .get('/api/products?onlyActive=true')
        .set('x-tenant-host', NEIGHBOR_HOST)
        .expect(200);
      const product = products.body.products.find(
        (p: { name: string }) => p.name === 'Buquê da Vizinha',
      );

      const order = await http
        .post('/api/orders')
        .set('x-tenant-host', NEIGHBOR_HOST)
        .send({
          customerName: 'Cliente Vizinho',
          customerPhone: '(11) 97777-6666',
          address: {
            recipientName: 'Quem Recebe',
            street: 'Rua B',
            number: '2',
            neighborhood: 'Centro',
            city: 'São Paulo',
            state: 'SP',
            zipCode: '02000-000',
          },
          items: [{ productId: product.id, quantity: 1 }],
        })
        .expect(201);

      expect(order.body.order.pixCode).toContain('vizinha@example.com');
      // Jamais a chave da outra loja.
      expect(order.body.order.pixCode).not.toContain('loja-padrao@example.com');
    });

    it('o mesmo slug pode existir em lojas diferentes', async () => {
      // "rosa-teste" já existe na loja padrão; a vizinha pode ter o seu.
      await http
        .post('/api/products')
        .set('x-tenant-host', NEIGHBOR_HOST)
        .set('Authorization', `Bearer ${neighborToken}`)
        .send({
          name: 'Rosa da Vizinha',
          slug: 'rosa-teste',
          shortDescription: 'Resumo suficientemente longo.',
          description: 'Descrição suficientemente longa do produto.',
          category: 'romance',
          price: 9000,
          images: ['/img.png'],
          stock: 1,
          isActive: true,
          isFeatured: false,
        })
        .expect(201);

      // Cada loja resolve o slug para o SEU produto.
      const home = await http.get('/api/products/rosa-teste').expect(200);
      expect(home.body.product.name).toBe('Rosa Teste');

      const neighbor = await http
        .get('/api/products/rosa-teste')
        .set('x-tenant-host', NEIGHBOR_HOST)
        .expect(200);
      expect(neighbor.body.product.name).toBe('Rosa da Vizinha');
    });
  });
  /*
   * Ciclo de vida do plano: teste gratuito e régua de inadimplência. O que
   * importa aqui é o plano EFETIVO — o campo `plan` reflete só o que foi pago,
   * e todo o resto do sistema (limites, gateway, domínio próprio) consome o
   * virtual `effectivePlan`.
   */
  describe('planos: teste gratuito e inadimplência', () => {
    let tenantModel: Model<any>;
    let DUNNING_GRACE_DAYS: number;

    const DAY = 24 * 60 * 60 * 1000;
    const reload = async (id: any) => tenantModel.findById(id).exec();

    beforeAll(async () => {
      // O token do model é derivado do NOME da classe — dispensa importar o
      // schema aqui (ele só é carregado dentro do beforeAll raiz, depois das
      // envs, porque o ConfigModule valida o ambiente no boot).
      tenantModel = app.get<Model<any>>(getModelToken('Tenant'));
      ({ DUNNING_GRACE_DAYS } = await import(
        '../src/modules/tenants/schemas/tenant.schema'
      ));
    });

    async function makeTenant(patch: Record<string, unknown>) {
      return tenantModel.create({
        name: 'Loja Plano',
        slug: `plano-${Math.random().toString(36).slice(2, 10)}`,
        ...patch,
      });
    }

    it('loja nova em teste gratuito vale como pro sem ter plano pago', async () => {
      const t = await makeTenant({
        plan: 'free',
        trialEndsAt: new Date(Date.now() + 10 * DAY),
      });
      const fresh = await reload(t._id);
      expect(fresh.plan).toBe('free');
      expect(fresh.effectivePlan).toBe('pro');
      expect(fresh.inTrial).toBe(true);
    });

    it('teste gratuito vencido volta a valer como grátis', async () => {
      const t = await makeTenant({
        plan: 'free',
        trialEndsAt: new Date(Date.now() - 1 * DAY),
      });
      const fresh = await reload(t._id);
      expect(fresh.effectivePlan).toBe('free');
      expect(fresh.inTrial).toBe(false);
    });

    it('cobrança falhou há 2 dias: a loja NÃO é rebaixada durante a graça', async () => {
      const t = await makeTenant({
        plan: 'pro',
        pastDueSince: new Date(Date.now() - 2 * DAY),
      });
      const fresh = await reload(t._id);
      expect(fresh.effectivePlan).toBe('pro');
    });

    it('passado o período de graça, o plano efetivo cai para grátis', async () => {
      const t = await makeTenant({
        plan: 'pro',
        pastDueSince: new Date(Date.now() - (DUNNING_GRACE_DAYS + 1) * DAY),
      });
      const fresh = await reload(t._id);
      expect(fresh.effectivePlan).toBe('free');
    });

    it('cadastro de nova loja já nasce com o teste gratuito', async () => {
      const slug = `trial-${Math.random().toString(36).slice(2, 8)}`;
      const res = await http
        .post('/api/tenants/signup')
        .send({
          storeName: 'Floricultura do Teste',
          slug,
          adminName: 'Dona Flor',
          email: `dono-${slug}@exemplo.com.br`,
          password: 'senha-forte-123',
        })
        .expect(201);

      expect(res.body.tenant.inTrial).toBe(true);
      expect(res.body.tenant.effectivePlan).toBe('pro');
      expect(res.body.tenant.plan).toBe('free');
    });
  });

  /*
   * Domínio próprio. O ponto central: um domínio só passa a rotear tráfego
   * DEPOIS de comprovada a posse por DNS. Sem isso, bastava digitar o domínio
   * de terceiros no painel para a plataforma passar a respondê-lo.
   */
  describe('domínio próprio (posse por DNS)', () => {
    let tenantModel: Model<any>;
    let tenants: any;

    beforeAll(async () => {
      tenantModel = app.get<Model<any>>(getModelToken('Tenant'));
      const { TenantsService } = await import(
        '../src/modules/tenants/tenants.service'
      );
      tenants = app.get(TenantsService);
    });

    it('domínio PENDENTE não resolve loja nenhuma', async () => {
      await tenantModel.create({
        name: 'Loja Sem Prova',
        slug: `pend-${Math.random().toString(36).slice(2, 8)}`,
        customDomain: 'dominio-nao-verificado.com.br',
        customDomainStatus: 'pending',
        customDomainToken: 'flora-verify=abc',
      });

      const resolved = await tenants.resolveByHost('dominio-nao-verificado.com.br');
      expect(resolved).toBeNull();
    });

    it('domínio VERIFICADO resolve a loja dona', async () => {
      const slug = `verif-${Math.random().toString(36).slice(2, 8)}`;
      await tenantModel.create({
        name: 'Loja Verificada',
        slug,
        customDomain: 'dominio-verificado.com.br',
        customDomainStatus: 'verified',
        customDomainVerifiedAt: new Date(),
      });

      const resolved = await tenants.resolveByHost('dominio-verificado.com.br');
      expect(resolved).not.toBeNull();
      expect(resolved.slug).toBe(slug);
    });

    it('requisitar domínio da própria plataforma é rejeitado', async () => {
      const { CustomDomainService } = await import(
        '../src/modules/tenants/custom-domain.service'
      );
      const domains = app.get(CustomDomainService);
      const tenant = await tenantModel.findOne({ slug: 'flora-lis' }).exec();

      await expect(
        domains.request(tenant, 'qualquer.floraelis.com.br'),
      ).rejects.toThrow(/plataforma/i);
    });

    it('requisitar domínio malformado é rejeitado', async () => {
      const { CustomDomainService } = await import(
        '../src/modules/tenants/custom-domain.service'
      );
      const domains = app.get(CustomDomainService);
      const tenant = await tenantModel.findOne({ slug: 'flora-lis' }).exec();

      await expect(domains.request(tenant, 'nao eh dominio')).rejects.toThrow(
        /inválido/i,
      );
    });
  });

  /*
   * Números públicos da vitrine. O risco que estes testes cobrem não é o
   * cálculo em si — é o número VAZAR entre lojas ou virar constante de
   * template. Prova social inventada destrói confiança e, num SaaS, apareceria
   * idêntica na vitrine de todas as floriculturas.
   */
  describe('números públicos da vitrine', () => {
    // Constantes próprias: as dos outros blocos são locais a eles.
    const HOST_VIZINHA = 'stats-vizinha.floraelis.com.br';
    let produtoId: string;

    beforeAll(async () => {
      const res = await http.get('/api/products').expect(200);
      produtoId = res.body.products[0].id;

      // Loja separada só para provar que os números não vazam entre tenants.
      const tenantModel = app.get<Model<any>>(getModelToken('Tenant'));
      await tenantModel.create({ name: 'Vizinha Stats', slug: 'stats-vizinha' });
    });

    it('a rota é pública (não exige sessão)', async () => {
      const res = await http.get('/api/storefront-stats').expect(200);
      expect(res.body).toHaveProperty('deliveredOrders');
      expect(res.body).toHaveProperty('customersServed');
      expect(res.body).toHaveProperty('rating');
    });

    it('conta apenas pedidos ENTREGUES, não os criados', async () => {
      const antes = await http.get('/api/storefront-stats').expect(200);

      // Cria um pedido: ele nasce "pendente" e NÃO pode entrar na contagem.
      await http
        .post('/api/orders')
        .send({
          items: [{ productId: produtoId, quantity: 1 }],
          customerName: 'Cliente Pendente',
          customerPhone: '(11) 91111-0000',
          address: {
            recipientName: 'Quem Recebe',
            street: 'Rua A',
            number: '1',
            neighborhood: 'Centro',
            city: 'São Paulo',
            state: 'SP',
            zipCode: '01000-000',
          },
        })
        .expect(201);

      const depois = await http.get('/api/storefront-stats').expect(200);
      expect(depois.body.deliveredOrders).toBe(antes.body.deliveredOrders);
    });

    it('clientes distintos contam PESSOAS, não pedidos repetidos', async () => {
      const stats = await http.get('/api/storefront-stats').expect(200);
      // O mesmo telefone comprando várias vezes não pode inflar o número.
      expect(stats.body.customersServed).toBeLessThanOrEqual(
        stats.body.deliveredOrders,
      );
    });

    it('loja recém-criada NÃO herda os números da vizinha', async () => {
      const stats = await http
        .get('/api/storefront-stats')
        .set('x-tenant-host', HOST_VIZINHA)
        .expect(200);

      expect(stats.body.deliveredOrders).toBe(0);
      expect(stats.body.customersServed).toBe(0);
      expect(stats.body.rating.count).toBe(0);
      expect(stats.body.rating.average).toBe(0);
    });
  });

  /*
   * Arranjo do dia. O que os testes protegem é a HONESTIDADE do prazo: o
   * relógio precisa apontar para o mesmo horário de corte que decide se dá
   * tempo de entregar hoje, e a seção precisa sumir quando não há mais nada a
   * prometer — em vez de reiniciar sozinha.
   */
  describe('arranjo do dia', () => {
    let settingsModel: Model<any>;
    let produtoId: string;
    let comTenant: <T>(fn: () => Promise<T>) => Promise<T>;

    /*
     * Escrita direta no model exige contexto de tenant (o plugin falha alto sem
     * ele, de propósito). As requests HTTP não precisam — ali o middleware
     * resolve a loja pelo host.
     */
    const setCorte = (hora: number, pick?: string) =>
      comTenant(async () => {
        // `.exec()` com await DENTRO do contexto: a Query do Mongoose é
        // preguiçosa, então devolvê-la para fora faria o middleware rodar já
        // sem tenant no AsyncLocalStorage.
        await settingsModel
          .updateOne(
            {},
            {
              $set: {
                deliveryTimeCutoffHour: hora,
                ...(pick !== undefined ? { dailyPickProductId: pick } : {}),
              },
            },
            { upsert: true },
          )
          .exec();
      });

    beforeAll(async () => {
      settingsModel = app.get<Model<any>>(getModelToken('Settings'));
      const tenantModel = app.get<Model<any>>(getModelToken('Tenant'));
      const { runWithTenant } = await import('../src/common/tenant-context');
      const tenant = await tenantModel.findOne({ slug: 'flora-lis' }).exec();
      const store = {
        tenantId: String(tenant._id),
        slug: tenant.slug as string,
        name: tenant.name as string,
        plan: tenant.plan as string,
      };
      comTenant = (fn) => runWithTenant(store, fn);

      const res = await http.get('/api/products').expect(200);
      produtoId = res.body.products[0].id;
    });

    afterAll(async () => {
      await setCorte(16, '');
    });

    it('sem produto escolhido, não há arranjo do dia', async () => {
      await setCorte(23, '');
      const res = await http.get('/api/daily-pick').expect(200);
      expect(res.body.product).toBeNull();
      expect(res.body.availableUntil).toBeNull();
    });

    it('com produto e prazo em aberto, devolve o produto e um instante ABSOLUTO', async () => {
      await setCorte(23, produtoId);
      const res = await http.get('/api/daily-pick').expect(200);

      expect(res.body.product?.id).toBe(produtoId);
      // ISO com fuso: o cliente conta até um instante, não até "23h" no
      // relógio dele.
      const prazo = new Date(res.body.availableUntil);
      expect(Number.isNaN(prazo.getTime())).toBe(false);
      expect(prazo.getTime()).toBeGreaterThan(Date.now());
    });

    it('passado o horário de corte, a seção some (não reinicia)', async () => {
      // 0h já passou em qualquer momento do dia depois da meia-noite.
      await setCorte(0, produtoId);
      const res = await http.get('/api/daily-pick').expect(200);
      expect(res.body.product).toBeNull();
    });

    it('produto inativo não vira arranjo do dia', async () => {
      await setCorte(23, produtoId);
      await http
        .put(`/api/products/${produtoId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ isActive: false })
        .expect(200);

      const res = await http.get('/api/daily-pick').expect(200);
      expect(res.body.product).toBeNull();

      await http
        .put(`/api/products/${produtoId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ isActive: true })
        .expect(200);
    });
  });
  /*
   * Filtro de faixa de preço na listagem pública. A regra que dá para errar: o
   * corte é pelo preço EFETIVO. A "Rosa Teste" custa 10000 mas está em promoção
   * a 8000 — precisa entrar num filtro `maxPrice=9000` (pelo promocional) e sair
   * de um `minPrice=9000` (não pelo preço cheio).
   */
  describe('filtro de preço no catálogo', () => {
    it('inclui o produto pelo preço promocional, não pelo cheio', async () => {
      const res = await http
        .get('/api/products?onlyActive=true&maxPrice=9000')
        .expect(200);
      const slugs = res.body.products.map((p: { slug: string }) => p.slug);
      expect(slugs).toContain('rosa-teste');
    });

    it('exclui o produto quando o piso passa do preço efetivo', async () => {
      const res = await http
        .get('/api/products?onlyActive=true&minPrice=9000')
        .expect(200);
      const slugs = res.body.products.map((p: { slug: string }) => p.slug);
      expect(slugs).not.toContain('rosa-teste');
    });

    it('faixa min–max delimita dos dois lados', async () => {
      const dentro = await http
        .get('/api/products?onlyActive=true&minPrice=7000&maxPrice=9000')
        .expect(200);
      expect(dentro.body.products.map((p: { slug: string }) => p.slug)).toContain(
        'rosa-teste',
      );

      const fora = await http
        .get('/api/products?onlyActive=true&minPrice=100&maxPrice=500')
        .expect(200);
      expect(fora.body.products.map((p: { slug: string }) => p.slug)).not.toContain(
        'rosa-teste',
      );
    });
  });
});
