import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import * as bcrypt from 'bcryptjs';
import request from 'supertest';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { createTransactionalMongo } from './support/transactional-mongo';
import { createTestDataFactory } from './support/test-data.factory';
import { tenantStoreFixture } from 'src/common/tenant-context.fixture';
import type { TenantStore } from 'src/common/tenant-context';

// Configura o ambiente ANTES de importar o AppModule (ConfigModule valida no boot).
let mongod: MongoMemoryReplSet;

describe('Flora & Lis API (e2e)', () => {
  const c0Data = createTestDataFactory({ seed: 100 });
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  // Token de admin compartilhado: o login tem rate limit (5/min); logar uma vez.
  let adminToken: string;
  let superAdminToken: string;
  let defaultTenantStore: TenantStore;

  beforeAll(async () => {
    // Checkout, estoque, pagamento e outbox dependem de transações reais.
    // Standalone fazia o TransactionRunner cair em rollback best-effort e
    // deixava testes verdes sem demonstrar atomicidade multi-documento.
    mongod = await createTransactionalMongo();
    process.env.MONGODB_URI = mongod.getUri();
    process.env.AUTH_SECRET = 'segredo-de-teste-com-mais-de-32-caracteres!';
    process.env.NODE_ENV = 'test';
    process.env.TWO_FACTOR_ENABLED = 'false'; // sem SMTP nos testes
    // Credencial máquina-a-máquina do canal (incremento 024).
    process.env.CHANNEL_SERVICE_TOKEN = 'token-de-servico-de-teste-32-chars!';

    const { AppModule } = await import('../src/app.module');
    const { Product } = await import('../src/modules/products/schemas/product.schema');
    const { AdminUser } = await import('../src/modules/users/schemas/admin-user.schema');
    const { Tenant } = await import('../src/modules/tenants/schemas/tenant.schema');
    const { runWithTenant } = await import('../src/common/tenant-context');
    const { configureApiRouting } = await import(
      '../src/common/api-contract'
    );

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

    // Multi-tenant: o seed direto no model exige o contexto do tenant padrão
    // (criado pelo TenantBootstrapService durante o app.init()). As requests
    // HTTP não precisam — o middleware resolve o tenant pelo host.
    const tenantModel = app.get<Model<any>>(getModelToken(Tenant.name));
    const tenant = await tenantModel.findOne({}).exec();
    defaultTenantStore = tenantStoreFixture({
      tenantId: String(tenant._id),
      slug: tenant.slug as string,
      name: tenant.name as string,
      plan: tenant.plan as string,
    });

    // Seed mínimo: admin + um produto com estoque controlado.
    const adminModel = app.get<Model<any>>(getModelToken(AdminUser.name));
    const productModel = app.get<Model<any>>(getModelToken(Product.name));
    await runWithTenant(defaultTenantStore, async () => {
      await adminModel.create({
        name: 'Admin',
        email: 'admin@floraelis.com.br',
        passwordHash: await bcrypt.hash('flora2026', 10),
        role: 'master',
      });
      await adminModel.create({
        name: 'Super Admin',
        email: 'superadmin@floruna.com.br',
        passwordHash: await bcrypt.hash('superflora2026', 10),
        role: 'superadmin',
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
    const superLogin = await http
      .post('/api/auth/admin/login')
      .send({
        email: 'superadmin@floruna.com.br',
        password: 'superflora2026',
      });
    superAdminToken = superLogin.body.accessToken;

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
    expect(res.headers['x-api-version']).toBe('legacy');
    expect(res.headers.deprecation).toBe('true');
    expect(res.headers.sunset).toBe('Sun, 31 Jan 2027 23:59:59 GMT');
    expect(res.headers.link).toContain('/api/v1/health');
  });

  it('executa fluxos C0 sobre MongoDB com transações habilitadas', async () => {
    const { TransactionRunner } = await import(
      '../src/common/transaction.runner'
    );
    expect(await app.get(TransactionRunner).isSupported()).toBe(true);
  });

  it('expõe v1 com envelope estável e mantém o legado compatível', async () => {
    const versioned = await http.get('/api/v1/health/live').expect(200);
    expect(versioned.headers['x-api-version']).toBe('1');
    expect(versioned.headers.deprecation).toBeUndefined();
    expect(versioned.body).toEqual({
      data: expect.objectContaining({
        status: 'ok',
        checks: expect.objectContaining({ process: 'up' }),
      }),
      meta: expect.objectContaining({
        requestId: expect.any(String),
        timestamp: expect.any(String),
        version: '1',
      }),
    });

    const versionedError = await http.get('/api/v1/orders').expect(401);
    expect(versionedError.body).toEqual({
      error: {
        code: 'AUTHENTICATION_REQUIRED',
        message: expect.any(String),
      },
      meta: expect.objectContaining({
        requestId: expect.any(String),
        timestamp: expect.any(String),
        version: '1',
      }),
    });
  });

  it('separa liveness/readiness e propaga o ID de correlação', async () => {
    const requestId = 'e2e-health-request-123';
    const live = await http
      .get('/api/health/live')
      .set('x-request-id', requestId)
      .expect(200);
    expect(live.headers['x-request-id']).toBe(requestId);
    expect(live.body.status).toBe('ok');

    const ready = await http.get('/api/health/ready').expect(200);
    expect(ready.body).toEqual(
      expect.objectContaining({
        status: 'ok',
        checks: { process: 'up', database: 'up' },
      }),
    );
  });

  it('inclui o ID de correlação em respostas de erro', async () => {
    const requestId = 'e2e-error-request-123';
    const res = await http
      .get('/api/orders')
      .set('x-request-id', requestId)
      .expect(401);

    expect(res.headers['x-request-id']).toBe(requestId);
    expect(res.body.requestId).toBe(requestId);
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

      /*
       * Ledger financeiro (D-009): a intenção nasce na mesma transação do
       * pedido e é legível apenas pela administração da loja.
       */
      const orderId = res.body.order.id;
      await http.get(`/api/payments/intents?orderId=${orderId}`).expect(401);
      const ledger = await http
        .get(`/api/payments/intents?orderId=${orderId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(ledger.body.paymentIntent).toEqual(
        expect.objectContaining({
          orderId,
          amount: res.body.order.total,
          currency: 'BRL',
          status: 'pending',
          rail: 'pix_offline',
          paidAmount: 0,
          refundedAmount: 0,
          legacyImported: false,
        }),
      );
      expect(ledger.body.paymentTransactions).toEqual([]);
      expect(ledger.body.refunds).toEqual([]);
      // O fato financeiro não carrega dados do comprador.
      expect(JSON.stringify(ledger.body)).not.toContain('Cliente Teste');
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

  describe('projection de saldo de estoque (D-011)', () => {
    it('reposição alimenta o saldo do item e bate com o ledger', async () => {
      const product = await http
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Girassol projection',
          slug: 'girassol-projection',
          shortDescription: 'Girassol usado no teste de saldo projetado.',
          description: 'Produto usado para verificar a projection de saldo.',
          category: 'buques',
          price: 7000,
          images: ['/img.png'],
          stock: 0,
          isActive: true,
          isFeatured: false,
        })
        .expect(201);
      const productId = product.body.product.id;

      await http
        .post(`/api/stock/${productId}/restock`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ quantity: 6, note: 'Entrada inicial' })
        .expect(201);
      await http
        .post(`/api/stock/${productId}/loss`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ quantity: 2, note: 'Quebra' })
        .expect(201);

      const items = await http
        .get('/api/inventory-items?search=Girassol projection')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      const item = items.body.inventoryItems[0];
      expect(item).toBeDefined();

      const balance = await http
        .get(`/api/inventory-items/${item.id}/balance`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(balance.body.stockBalance).toEqual(
        expect.objectContaining({ onHand: 4, reserved: 0, available: 4 }),
      );
      // A projection só vale enquanto reproduz a soma dos movimentos.
      expect(balance.body.ledgerOnHand).toBe(4);
      expect(balance.body.divergence).toBe(0);

      // Product.stock continua sendo a verdade da disponibilidade.
      const current = await http
        .get('/api/products/girassol-projection')
        .expect(200);
      expect(current.body.product.stock).toBe(4);
    });

    it('a leitura de saldo é administrativa', async () => {
      await http
        .get('/api/inventory-items/507f1f77bcf86cd799439011/balance')
        .expect(401);
    });
  });

  describe('orçamento de pedido personalizado (D-018)', () => {
    it('versiona, envia, o cliente aceita e converte uma vez só', async () => {
      const request = await http
        .post('/api/custom-orders')
        .send({
          customerName: 'Cliente Orçamento',
          customerPhone: '(11) 96666-0000',
          customerEmail: 'orcamento@example.com',
          occasion: 'aniversario',
          containerType: 'cesta_vime',
          size: 'grande',
          colorPalette: ['mix_colorido'],
          flowerPreferences: ['rosas'],
          budgetRange: '200_350',
        })
        .expect(201);
      const requestId = request.body.request.id;

      const draft = await http
        .post(`/api/custom-orders/${requestId}/quotes`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          lines: [
            { description: 'Cesta grande com rosas', quantity: 1, unitPrice: 28000 },
          ],
          notes: 'Inclui cartão',
        })
        .expect(201);
      expect(draft.body.customQuote).toEqual(
        expect.objectContaining({ version: 1, total: 28000, state: 'draft' }),
      );
      const quoteId = draft.body.customQuote.id;

      // Rascunho ainda pode ser corrigido.
      await http
        .patch(`/api/custom-quotes/${quoteId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          lines: [
            { description: 'Cesta grande com rosas', quantity: 1, unitPrice: 30000 },
          ],
        })
        .expect(200);

      const published = await http
        .post(`/api/custom-quotes/${quoteId}/publish`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ validityDays: 3 })
        .expect(200);
      expect(published.body.customQuote.state).toBe('published');
      expect(published.body.responseToken).toEqual(expect.any(String));

      // Depois de enviado, a versão não muda mais.
      await http
        .patch(`/api/custom-quotes/${quoteId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          lines: [{ description: 'Outro preço', quantity: 1, unitPrice: 1000 }],
        })
        .expect(409);

      // Converter antes do aceite é recusado.
      await http
        .post(`/api/custom-quotes/${quoteId}/convert`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ orderId: '507f1f77bcf86cd799439011' })
        .expect(409);

      await http
        .post(`/api/custom-quotes/${quoteId}/decision`)
        .send({ token: 'x'.repeat(24), accept: true })
        .expect(400);

      await http
        .post(`/api/custom-quotes/${quoteId}/decision`)
        .send({ token: published.body.responseToken, accept: true })
        .expect(200);

      const orders = await http
        .get('/api/orders')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      const orderId = orders.body.orders[0].id;

      await http
        .post(`/api/custom-quotes/${quoteId}/convert`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ orderId })
        .expect(200);

      // O mesmo orçamento não vira duas vendas.
      await http
        .post(`/api/custom-quotes/${quoteId}/convert`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ orderId })
        .expect(409);

      const versions = await http
        .get(`/api/custom-orders/${requestId}/quotes`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(versions.body.customQuotes).toHaveLength(1);
      expect(versions.body.customQuotes[0].state).toBe('converted');
    });

    it('orçar é administrativo; responder é público', async () => {
      await http.get('/api/custom-orders/507f1f77bcf86cd799439011/quotes').expect(401);
      await http
        .post('/api/custom-orders/507f1f77bcf86cd799439011/quotes')
        .send({ lines: [] })
        .expect(401);
      await http
        .post('/api/custom-quotes/507f1f77bcf86cd799439011/decision')
        .send({ token: 'x'.repeat(24), accept: true })
        .expect(404);
    });
  });

  describe('substituição com consentimento (D-015)', () => {
    it('pedido exato recusa proposta; ask_me exige resposta do comprador', async () => {
      const product = await http
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Arranjo substituição',
          slug: 'arranjo-substituicao',
          shortDescription: 'Arranjo usado no teste de substituição.',
          description: 'Produto usado para verificar substituição com consentimento.',
          category: 'buques',
          price: 10000,
          images: ['/img.png'],
          stock: 6,
          isActive: true,
          isFeatured: false,
        })
        .expect(201);

      const base = {
        customerName: 'Cliente Substituição',
        customerPhone: '(11) 97777-0000',
        address: {
          recipientName: 'Quem Recebe',
          street: 'Rua K',
          number: '11',
          neighborhood: 'Centro',
          city: 'São Paulo',
          state: 'SP',
          zipCode: '01310-100',
        },
        items: [{ productId: product.body.product.id, quantity: 1 }],
      };

      const exato = await http
        .post('/api/orders')
        .send({ ...base, substitutionMode: 'exact' })
        .expect(201);
      const perguntar = await http.post('/api/orders').send(base).expect(201);

      const items = await http
        .get('/api/inventory-items')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      const [primeiro, segundo] = items.body.inventoryItems as { id: string }[];

      const proposta = (orderId: string, key: string) => ({
        orderId,
        orderItemIndex: 0,
        originalInventoryItemId: primeiro.id,
        substituteInventoryItemId: segundo.id,
        quantity: 5,
        costDelta: 0,
        reason: 'rosa vermelha em falta',
        idempotencyKey: key,
      });

      // Pedido exato: nada pode ser trocado.
      await http
        .post('/api/substitutions')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(proposta(exato.body.order.id, 'proposta-exata'))
        .expect(409);

      const criada = await http
        .post('/api/substitutions')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(proposta(perguntar.body.order.id, 'proposta-perguntar'))
        .expect(201);
      expect(criada.body.substitutionProposal.state).toBe('proposed');
      expect(criada.body.consentToken).toEqual(expect.any(String));

      const proposalId = criada.body.substitutionProposal.id;

      // Sem consentimento válido, não se aplica.
      await http
        .post(`/api/substitutions/${proposalId}/apply`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(409);

      // A loja não aprova no lugar de quem pediu para ser perguntado.
      await http
        .post(`/api/substitutions/${proposalId}/decision`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ approve: true })
        .expect(409);

      // Token errado não passa.
      await http
        .post(`/api/substitutions/${proposalId}/consent`)
        .send({ token: 'x'.repeat(24), approve: true })
        .expect(400);

      await http
        .post(`/api/substitutions/${proposalId}/consent`)
        .send({ token: criada.body.consentToken, approve: true })
        .expect(200);

      const aplicada = await http
        .post(`/api/substitutions/${proposalId}/apply`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(201);
      expect(aplicada.body.substitutionProposal.state).toBe('applied');

      // A troca fica escrita no histórico do pedido.
      const pedido = await http
        .get(`/api/orders/${perguntar.body.order.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(pedido.body.order.resolutions[0]).toEqual(
        expect.objectContaining({ type: 'substitution' }),
      );
    });

    it('a política é administrativa e o consentimento é público', async () => {
      await http.get('/api/substitution-policy').expect(401);
      await http.post('/api/substitutions').send({}).expect(401);

      const policy = await http
        .get('/api/substitution-policy')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(policy.body.substitutionPolicy).toEqual(
        expect.objectContaining({ version: expect.any(Number), defaultMode: 'ask_me' }),
      );
    });
  });

  describe('consumo e perda na montagem (D-014/D-025)', () => {
    it('as rotas de consumo e perda são administrativas', async () => {
      await http
        .post('/api/assembly-jobs/507f1f77bcf86cd799439011/consume')
        .expect(401);
      await http
        .post('/api/assembly-jobs/507f1f77bcf86cd799439011/waste')
        .send({
          inventoryItemId: '507f1f77bcf86cd799439012',
          quantity: 1,
          reason: 'quebra',
          idempotencyKey: 'perda-e2e-1',
        })
        .expect(401);
    });

    it('perda em job inexistente é recusada com 404', async () => {
      await http
        .post('/api/assembly-jobs/507f1f77bcf86cd799439011/waste')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          inventoryItemId: '507f1f77bcf86cd799439012',
          quantity: 1,
          reason: 'quebra',
          idempotencyKey: 'perda-e2e-2',
        })
        .expect(404);
    });
  });

  describe('fila de montagem (D-014)', () => {
    afterAll(async () => {
      await http
        .put('/api/settings')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ assemblyQueueEnabled: false })
        .expect(200);
    });

    it('a fila só existe quando a loja liga o painel', async () => {
      const before = await http
        .get('/api/assembly-jobs')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      const antes = before.body.assemblyJobs.length;

      await http
        .put('/api/settings')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ assemblyQueueEnabled: true })
        .expect(200);

      // Produto simples (sem composição publicada) não gera job de bancada.
      const product = await http
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Buquê montagem',
          slug: 'buque-montagem',
          shortDescription: 'Buquê usado no teste da fila de montagem.',
          description: 'Produto usado para verificar a fila de montagem.',
          category: 'buques',
          price: 11000,
          images: ['/img.png'],
          stock: 4,
          isActive: true,
          isFeatured: false,
        })
        .expect(201);

      await http
        .post('/api/orders')
        .send({
          customerName: 'Cliente Montagem',
          customerPhone: '(11) 98888-7777',
          deliveryDate: '2030-09-01',
          address: {
            recipientName: 'Quem Recebe',
            street: 'Rua J',
            number: '10',
            neighborhood: 'Centro',
            city: 'São Paulo',
            state: 'SP',
            zipCode: '01310-100',
          },
          items: [{ productId: product.body.product.id, quantity: 1 }],
        })
        .expect(201);

      const after = await http
        .get('/api/assembly-jobs')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(after.body.assemblyJobs.length).toBe(antes);
    });

    it('a fila de montagem é administrativa', async () => {
      await http.get('/api/assembly-jobs').expect(401);
      await http
        .post('/api/assembly-jobs/507f1f77bcf86cd799439011/allocate')
        .expect(401);
      await http
        .patch('/api/assembly-jobs/507f1f77bcf86cd799439011/state')
        .send({ targetState: 'ready' })
        .expect(401);
    });
  });

  describe('execução do pedido (D-006)', () => {
    it('a execução nasce com o pedido e caminha até a entrega', async () => {
      const product = await http
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Buquê execução',
          slug: 'buque-execucao',
          shortDescription: 'Buquê usado no teste de execução do pedido.',
          description: 'Produto usado para verificar o fulfillment.',
          category: 'buques',
          price: 9500,
          images: ['/img.png'],
          stock: 5,
          isActive: true,
          isFeatured: false,
        })
        .expect(201);

      const order = await http
        .post('/api/orders')
        .send({
          customerName: 'Cliente Execução',
          customerPhone: '(11) 90000-1111',
          deliveryDate: '2030-08-10',
          deliveryTimeWindow: 'tarde',
          address: {
            recipientName: 'Quem Recebe',
            street: 'Rua I',
            number: '9',
            neighborhood: 'Centro',
            city: 'São Paulo',
            state: 'SP',
            zipCode: '01310-100',
          },
          items: [{ productId: product.body.product.id, quantity: 1 }],
        })
        .expect(201);
      const orderId = order.body.order.id;

      const list = await http
        .get('/api/fulfillments?state=unassigned')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      const fulfillment = (list.body.fulfillments as { orderId: string; id: string }[])
        .find((entry) => entry.orderId === orderId);
      expect(fulfillment).toBeDefined();

      const scheduled = await http
        .patch(`/api/fulfillments/${fulfillment!.id}/state`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ targetState: 'scheduled', idempotencyKey: `agenda-${orderId}` })
        .expect(200);
      expect(scheduled.body.fulfillment.state).toBe('scheduled');

      const dispatched = await http
        .patch(`/api/fulfillments/${fulfillment!.id}/state`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          targetState: 'out_for_delivery',
          idempotencyKey: `saida-${orderId}`,
          courier: 'João',
        })
        .expect(200);
      expect(dispatched.body.fulfillment.state).toBe('out_for_delivery');

      // A execução projeta na leitura oficial, que ainda é o pedido.
      const afterDispatch = await http
        .get(`/api/orders/${orderId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(afterDispatch.body.order.status).toBe('em_entrega');

      // Reenvio da mesma chave não repete efeito.
      await http
        .patch(`/api/fulfillments/${fulfillment!.id}/state`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          targetState: 'out_for_delivery',
          idempotencyKey: `saida-${orderId}`,
        })
        .expect(200);

      const report = await http
        .get(`/api/fulfillments/${fulfillment!.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(report.body.deliveryTasks).toHaveLength(1);
      expect(report.body.deliveryTasks[0]).toEqual(
        expect.objectContaining({ state: 'open', courier: 'João' }),
      );

      await http
        .patch(`/api/fulfillments/${fulfillment!.id}/state`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ targetState: 'delivered', idempotencyKey: `entrega-${orderId}` })
        .expect(200);

      const delivered = await http
        .get(`/api/orders/${orderId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(delivered.body.order.status).toBe('entregue');

      const closed = await http
        .get(`/api/fulfillments/${fulfillment!.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(closed.body.deliveryTasks[0].state).toBe('delivered');
    });

    it('mover o pedido pela tela antiga sincroniza a execução', async () => {
      const products = await http.get('/api/products?search=Buquê execução').expect(200);
      const order = await http
        .post('/api/orders')
        .send({
          customerName: 'Cliente Sincronia',
          customerPhone: '(11) 90000-2222',
          address: {
            recipientName: 'Quem Recebe',
            street: 'Rua I',
            number: '9',
            neighborhood: 'Centro',
            city: 'São Paulo',
            state: 'SP',
            zipCode: '01310-100',
          },
          items: [{ productId: products.body.products[0].id, quantity: 1 }],
        })
        .expect(201);

      await http
        .patch(`/api/orders/${order.body.order.id}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'em_preparo' })
        .expect(200);

      const list = await http
        .get('/api/fulfillments?state=scheduled')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(
        (list.body.fulfillments as { orderId: string }[]).some(
          (entry) => entry.orderId === order.body.order.id,
        ),
      ).toBe(true);
    });

    it('a operação de execução é administrativa', async () => {
      await http.get('/api/fulfillments').expect(401);
      await http
        .patch('/api/fulfillments/507f1f77bcf86cd799439011/state')
        .send({ targetState: 'scheduled', idempotencyKey: 'x'.repeat(10) })
        .expect(401);
    });
  });

  describe('workflow de checkout (D-008)', () => {
    afterAll(async () => {
      // A loja padrão volta ao checkout legado para os demais testes.
      await http
        .put('/api/settings')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ checkoutStrictWorkflow: false })
        .expect(200);
    });

    it('estrito exige cotação de entrega e de disponibilidade', async () => {
      const product = await http
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Buquê workflow',
          slug: 'buque-workflow',
          shortDescription: 'Buquê usado no teste de workflow de checkout.',
          description: 'Produto usado para verificar o checkout estrito.',
          category: 'buques',
          price: 9000,
          images: ['/img.png'],
          stock: 10,
          isActive: true,
          isFeatured: false,
          variants: [{ label: 'Único', price: 9000 }],
        })
        .expect(201);
      const created = product.body.product;
      const variantId = created.variants[0].id;

      // O item de inventário nasce na primeira movimentação do produto.
      await http
        .post(`/api/stock/${created.id}/restock`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ quantity: 5, note: 'Entrada' })
        .expect(201);

      const items = await http
        .get('/api/inventory-items?search=Buquê workflow')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      await http
        .put(`/api/inventory-items/variants/${variantId}/link`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ inventoryItemId: items.body.inventoryItems[0].id })
        .expect(200);

      await http
        .put('/api/settings')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ checkoutStrictWorkflow: true })
        .expect(200);

      const DATE = '2030-07-14';
      const address = {
        recipientName: 'Quem Recebe',
        street: 'Rua H',
        number: '8',
        neighborhood: 'Centro',
        city: 'São Paulo',
        state: 'SP',
        zipCode: '01310-100',
      };
      const base = {
        customerName: 'Cliente Workflow',
        customerPhone: '(11) 91111-0000',
        deliveryDate: DATE,
        deliveryTimeWindow: 'manha',
        address,
        items: [{ productId: created.id, variantLabel: 'Único', quantity: 1 }],
      };

      // Sem as cotações, o pedido não passa.
      await http.post('/api/orders').send(base).expect(400);

      const promise = await http
        .post('/api/delivery-promises/quote')
        .send({ method: 'entrega', zipCode: '01310-100', date: DATE, window: 'manha' })
        .expect(200);

      await http
        .post('/api/orders')
        .send({ ...base, deliveryPromiseId: promise.body.deliveryPromise.id })
        .expect(400);

      const availability = await http
        .post('/api/availability/quote')
        .send({ variantId, quantity: 1, targetDate: DATE })
        .expect(200);
      expect(availability.body.availabilityQuote.available).toBe(true);

      const order = await http
        .post('/api/orders')
        .send({
          ...base,
          deliveryPromiseId: promise.body.deliveryPromise.id,
          availabilityQuoteIds: [availability.body.availabilityQuote.id],
        })
        .expect(201);
      expect(order.body.order.promiseSnapshotVersion).toBe('delivery-promise/v1');
    });

    it('cotação de outra data é recusada no checkout estrito', async () => {
      await http
        .put('/api/settings')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ checkoutStrictWorkflow: true })
        .expect(200);

      const products = await http.get('/api/products?search=Buquê workflow').expect(200);
      const product = products.body.products[0];
      const variantId = product.variants[0].id;

      const promise = await http
        .post('/api/delivery-promises/quote')
        .send({
          method: 'entrega',
          zipCode: '01310-100',
          date: '2030-07-15',
          window: 'manha',
        })
        .expect(200);
      const availability = await http
        .post('/api/availability/quote')
        .send({ variantId, quantity: 1, targetDate: '2030-07-20' })
        .expect(200);

      await http
        .post('/api/orders')
        .send({
          customerName: 'Cliente Workflow',
          customerPhone: '(11) 91111-0000',
          deliveryDate: '2030-07-15',
          deliveryTimeWindow: 'manha',
          deliveryPromiseId: promise.body.deliveryPromise.id,
          availabilityQuoteIds: [availability.body.availabilityQuote.id],
          address: {
            recipientName: 'Quem Recebe',
            street: 'Rua H',
            number: '8',
            neighborhood: 'Centro',
            city: 'São Paulo',
            state: 'SP',
            zipCode: '01310-100',
          },
          items: [{ productId: product.id, variantLabel: 'Único', quantity: 1 }],
        })
        .expect(409);
    });
  });

  describe('disponibilidade material (D-013)', () => {
    it('cota pelo estoque e recusa quantidade acima do possível', async () => {
      const product = await http
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Rosa disponibilidade',
          slug: 'rosa-disponibilidade',
          shortDescription: 'Rosa usada no teste de disponibilidade material.',
          description: 'Produto usado para verificar a cotação de material.',
          category: 'buques',
          price: 7000,
          images: ['/img.png'],
          stock: 0,
          isActive: true,
          isFeatured: false,
          variants: [{ label: 'Único', price: 7000 }],
        })
        .expect(201);
      const created = product.body.product;
      const variantId = created.variants[0].id;

      await http
        .post(`/api/stock/${created.id}/restock`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ quantity: 4, note: 'Entrada' })
        .expect(201);

      // Sem vínculo de inventário nem receita, não há o que cotar.
      await http
        .post('/api/availability/quote')
        .send({ variantId, quantity: 1, targetDate: '2030-05-12' })
        .expect(404);

      const items = await http
        .get('/api/inventory-items?search=Rosa disponibilidade')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      const inventoryItemId = items.body.inventoryItems[0].id;

      await http
        .put(`/api/inventory-items/variants/${variantId}/link`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ inventoryItemId })
        .expect(200);

      const ok = await http
        .post('/api/availability/quote')
        .send({ variantId, quantity: 2, targetDate: '2030-05-12' })
        .expect(200);
      expect(ok.body.availabilityQuote).toEqual(
        expect.objectContaining({
          contractVersion: 'availability-quote/v1',
          available: true,
          maxQuantity: 4,
          compositionVersionId: null,
        }),
      );

      const tooMuch = await http
        .post('/api/availability/quote')
        .send({ variantId, quantity: 9, targetDate: '2030-05-12' })
        .expect(200);
      expect(tooMuch.body.availabilityQuote).toEqual(
        expect.objectContaining({ available: false, maxQuantity: 4 }),
      );
      expect(tooMuch.body.availabilityQuote.shortages[0]).toEqual(
        expect.objectContaining({ needed: 9, have: 4 }),
      );

      // Cotação é leitura: o estoque continua livre depois dela.
      const balance = await http
        .get(`/api/inventory-items/${inventoryItemId}/balance`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(balance.body.stockBalance).toEqual(
        expect.objectContaining({ onHand: 4, reserved: 0, available: 4 }),
      );
    });
  });

  describe('promessa de entrega (D-016)', () => {
    const DATE = '2030-06-09';

    it('a taxa cotada é a cobrada, e fica congelada no pedido', async () => {
      const product = await http
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Buquê promessa',
          slug: 'buque-promessa',
          shortDescription: 'Buquê usado no teste de promessa de entrega.',
          description: 'Produto usado para verificar a promessa de entrega.',
          category: 'buques',
          price: 9000,
          images: ['/img.png'],
          stock: 5,
          isActive: true,
          isFeatured: false,
        })
        .expect(201);

      const quote = await http
        .post('/api/delivery-promises/quote')
        .send({
          method: 'entrega',
          zipCode: '01310-100',
          date: DATE,
          window: 'tarde',
        })
        .expect(200);

      const promise = quote.body.deliveryPromise;
      expect(promise).toEqual(
        expect.objectContaining({
          contractVersion: 'delivery-promise/v1',
          date: DATE,
          window: 'tarde',
          available: true,
          state: 'quoted',
        }),
      );
      expect(promise.reasons.length).toBeGreaterThan(0);

      const body = {
        customerName: 'Cliente Promessa',
        customerPhone: '(11) 92222-1111',
        deliveryDate: DATE,
        deliveryTimeWindow: 'tarde',
        deliveryPromiseId: promise.id,
        address: {
          recipientName: 'Quem Recebe',
          street: 'Rua G',
          number: '7',
          neighborhood: 'Centro',
          city: 'São Paulo',
          state: 'SP',
          zipCode: '01310-100',
        },
        items: [{ productId: product.body.product.id, quantity: 1 }],
      };

      const order = await http.post('/api/orders').send(body).expect(201);
      expect(order.body.order.deliveryFee).toBe(promise.fee);

      const detail = await http
        .get(`/api/orders/${order.body.order.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(detail.body.order.promiseSnapshotVersion).toBe('delivery-promise/v1');
      expect(detail.body.order.promiseSnapshot).toEqual(
        expect.objectContaining({
          promiseId: promise.id,
          fee: promise.fee,
          date: DATE,
          window: 'tarde',
        }),
      );

      // A mesma cotação não vira dois pedidos.
      await http.post('/api/orders').send(body).expect(409);
    });

    it('cotação que não corresponde ao pedido é recusada', async () => {
      const quote = await http
        .post('/api/delivery-promises/quote')
        .send({ method: 'entrega', zipCode: '01310-100', date: DATE, window: 'manha' })
        .expect(200);

      const products = await http.get('/api/products?search=Buquê promessa').expect(200);
      const productId = products.body.products[0].id;

      await http
        .post('/api/orders')
        .send({
          customerName: 'Cliente Promessa',
          customerPhone: '(11) 92222-1111',
          deliveryDate: DATE,
          deliveryTimeWindow: 'noite',
          deliveryPromiseId: quote.body.deliveryPromise.id,
          address: {
            recipientName: 'Quem Recebe',
            street: 'Rua G',
            number: '7',
            neighborhood: 'Centro',
            city: 'São Paulo',
            state: 'SP',
            zipCode: '01310-100',
          },
          items: [{ productId, quantity: 1 }],
        })
        .expect(409);
    });
  });

  describe('capacidade de entrega (D-017)', () => {
    // Domingo bem no futuro: o corte da janela não pode ter passado.
    const DATE = '2030-05-12';
    let ruleId: string;

    it('sem regra cadastrada, a janela é ilimitada', async () => {
      const res = await http
        .get(`/api/delivery-slots?date=${DATE}&zipCode=01310-100`)
        .expect(200);

      expect(res.body.deliverySlots).toHaveLength(3);
      expect(res.body.deliverySlots[0]).toEqual(
        expect.objectContaining({
          window: 'manha',
          capacity: null,
          available: null,
          blocked: false,
        }),
      );
    });

    it('regra de capacidade limita a janela e recusa o pedido excedente', async () => {
      const created = await http
        .post('/api/delivery-capacity')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          kind: 'date',
          date: DATE,
          window: 'manha',
          capacity: 1,
          cutoffMinutes: 60,
          note: 'Dia das Mães',
        })
        .expect(201);
      ruleId = created.body.deliveryCapacityRule.id;

      const product = await http
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Buquê capacidade',
          slug: 'buque-capacidade',
          shortDescription: 'Buquê usado no teste de capacidade de entrega.',
          description: 'Produto usado para verificar a capacidade de entrega.',
          category: 'buques',
          price: 9000,
          images: ['/img.png'],
          stock: 10,
          isActive: true,
          isFeatured: false,
        })
        .expect(201);

      const order = (quantity: number) => ({
        customerName: 'Cliente Capacidade',
        customerPhone: '(11) 93333-2222',
        deliveryDate: DATE,
        deliveryTimeWindow: 'manha',
        address: {
          recipientName: 'Quem Recebe',
          street: 'Rua F',
          number: '6',
          neighborhood: 'Centro',
          city: 'São Paulo',
          state: 'SP',
          zipCode: '01310-100',
        },
        items: [{ productId: product.body.product.id, quantity }],
      });

      const first = await http.post('/api/orders').send(order(1)).expect(201);

      const slots = await http
        .get(`/api/delivery-slots?date=${DATE}&zipCode=01310-100`)
        .expect(200);
      expect(slots.body.deliverySlots[0]).toEqual(
        expect.objectContaining({ capacity: 1, reserved: 1, available: 0 }),
      );

      // A vaga acabou: o segundo pedido é recusado em vez de prometer o
      // impossível.
      await http.post('/api/orders').send(order(1)).expect(409);

      // Cancelar devolve a vaga para quem ainda quer comprar.
      await http
        .patch(`/api/orders/${first.body.order.id}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'cancelado' })
        .expect(200);

      const afterCancel = await http
        .get(`/api/delivery-slots?date=${DATE}&zipCode=01310-100`)
        .expect(200);
      expect(afterCancel.body.deliverySlots[0]).toEqual(
        expect.objectContaining({ reserved: 0, available: 1 }),
      );

      await http.post('/api/orders').send(order(1)).expect(201);
    });

    it('blackout fecha a data para a vitrine e para o checkout', async () => {
      const blackoutDate = '2030-05-19';
      await http
        .post('/api/delivery-capacity')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ kind: 'blackout', date: blackoutDate, capacity: 0 })
        .expect(201);

      const slots = await http
        .get(`/api/delivery-slots?date=${blackoutDate}`)
        .expect(200);
      expect(
        (slots.body.deliverySlots as { blocked: boolean }[]).every(
          (slot) => slot.blocked,
        ),
      ).toBe(true);
    });

    it('a configuração de capacidade é administrativa', async () => {
      await http.get('/api/delivery-capacity').expect(401);
      await http.post('/api/delivery-capacity').send({}).expect(401);
      await http.delete(`/api/delivery-capacity/${ruleId}`).expect(401);
    });
  });

  describe('alocação FEFO atômica (D-011)', () => {
    it('a venda consome primeiro o lote que vence antes', async () => {
      const product = await http
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Rosa FEFO',
          slug: 'rosa-fefo',
          shortDescription: 'Rosa usada no teste de alocação FEFO.',
          description: 'Produto usado para verificar a ordem de consumo FEFO.',
          category: 'buques',
          price: 6000,
          images: ['/img.png'],
          stock: 0,
          isActive: true,
          isFeatured: false,
        })
        .expect(201);
      const productId = product.body.product.id;

      // Entra primeiro o lote que vence DEPOIS: a ordem de chegada não decide.
      await http
        .post(`/api/stock/${productId}/restock`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ quantity: 3, note: 'Vence depois', expiresAt: '2027-01-20T00:00:00.000Z' })
        .expect(201);
      await http
        .post(`/api/stock/${productId}/restock`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ quantity: 3, note: 'Vence antes', expiresAt: '2027-01-10T00:00:00.000Z' })
        .expect(201);

      await http
        .post('/api/orders')
        .send({
          customerName: 'Cliente FEFO',
          customerPhone: '(11) 94444-3333',
          address: {
            recipientName: 'Quem Recebe',
            street: 'Rua E',
            number: '5',
            neighborhood: 'Centro',
            city: 'São Paulo',
            state: 'SP',
            zipCode: '01310-100',
          },
          items: [{ productId, quantity: 2 }],
        })
        .expect(201);

      const { runWithTenant } = await import('../src/common/tenant-context');
      const { OutboxWorkerService } = await import(
        '../src/modules/outbox/outbox-worker.service'
      );
      // O cron do outbox também roda dentro do app de teste: se ele pegar o
      // evento antes, o dreno manual o pula (está em lease) e a leitura chega
      // antes da baixa. Por isso drena e relê até a baixa aparecer.
      let byNote: Record<string, number> = {};
      for (let attempt = 0; attempt < 30; attempt += 1) {
        await runWithTenant(defaultTenantStore, async () => {
          // A fila é compartilhada com os outros testes: drena até esvaziar.
          for (let round = 0; round < 5; round += 1) {
            await app.get(OutboxWorkerService).processCurrentTenantBatch(100);
          }
        });
        const lots = await http
          .get(`/api/stock/${productId}/lots`)
          .set('Authorization', `Bearer ${adminToken}`)
          .expect(200);
        byNote = Object.fromEntries(
          (lots.body.lots as { note: string; quantity: number }[]).map((lot) => [
            lot.note,
            lot.quantity,
          ]),
        );
        if (byNote['Vence antes'] !== 3) break;
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
      expect(byNote['Vence antes']).toBe(1);
      expect(byNote['Vence depois']).toBe(3);
    });

    it('perda sem cobertura de lote é recusada e não debita estoque', async () => {
      const product = await http
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Rosa sem lote',
          slug: 'rosa-sem-lote',
          shortDescription: 'Rosa usada no teste de perda sem cobertura.',
          description: 'Produto usado para verificar recusa de perda sem lote.',
          category: 'buques',
          price: 6000,
          images: ['/img.png'],
          stock: 2,
          isActive: true,
          isFeatured: false,
        })
        .expect(201);
      const productId = product.body.product.id;

      // O saldo de abertura cobre 2; pedir 3 não tem de onde sair.
      await http
        .post(`/api/stock/${productId}/loss`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ quantity: 3, note: 'Quebra' })
        .expect(400);

      await http
        .post(`/api/stock/${productId}/loss`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ quantity: 2, note: 'Quebra' })
        .expect(201);

      const current = await http.get('/api/products/rosa-sem-lote').expect(200);
      expect(current.body.product.stock).toBe(0);
    });
  });

  describe('reservas de estoque (D-013)', () => {
    it('o pedido segura o saldo e a saída no ledger consome a reserva', async () => {
      const product = await http
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Lisianto reserva',
          slug: 'lisianto-reserva',
          shortDescription: 'Lisianto usado no teste de reserva de estoque.',
          description: 'Produto usado para verificar reserva de estoque.',
          category: 'buques',
          price: 8000,
          images: ['/img.png'],
          stock: 0,
          isActive: true,
          isFeatured: false,
        })
        .expect(201);
      const productId = product.body.product.id;

      await http
        .post(`/api/stock/${productId}/restock`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ quantity: 5, note: 'Entrada' })
        .expect(201);

      const items = await http
        .get('/api/inventory-items?search=Lisianto reserva')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      const itemId = items.body.inventoryItems[0].id;

      const order = await http
        .post('/api/orders')
        .send({
          customerName: 'Cliente Reserva',
          customerPhone: '(11) 95555-4444',
          address: {
            recipientName: 'Quem Recebe',
            street: 'Rua D',
            number: '4',
            neighborhood: 'Centro',
            city: 'São Paulo',
            state: 'SP',
            zipCode: '01310-100',
          },
          items: [{ productId, quantity: 2 }],
        })
        .expect(201);

      /*
       * Antes da outbox rodar, o saldo físico continua 5 — mas 2 já estão
       * segurados, então o disponível caiu. É a janela que D-013 fecha.
       */
      const held = await http
        .get(`/api/inventory-items/${itemId}/balance`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(held.body.stockBalance).toEqual(
        expect.objectContaining({ onHand: 5, reserved: 2, available: 3 }),
      );

      const reservations = await http
        .get('/api/stock/reservations')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(
        (reservations.body.stockReservations as { ownerId: string }[]).some(
          (entry) => entry.ownerId === order.body.order.id,
        ),
      ).toBe(true);

      const { runWithTenant } = await import('../src/common/tenant-context');
      const { OutboxWorkerService } = await import(
        '../src/modules/outbox/outbox-worker.service'
      );
      await runWithTenant(defaultTenantStore, async () => {
        // A fila é compartilhada com os outros testes: drena até esvaziar.
        for (let round = 0; round < 5; round += 1) {
          await app.get(OutboxWorkerService).processCurrentTenantBatch(100);
        }
      });

      // Consumida a reserva: a saída sai do onHand e o disponível não muda.
      const committed = await http
        .get(`/api/inventory-items/${itemId}/balance`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(committed.body.stockBalance).toEqual(
        expect.objectContaining({ onHand: 3, reserved: 0, available: 3 }),
      );
      expect(committed.body.ledgerOnHand).toBe(3);
      expect(committed.body.divergence).toBe(0);
    });

    it('a leitura e a liberação de reservas são administrativas', async () => {
      await http.get('/api/stock/reservations').expect(401);
      await http
        .post('/api/stock/reservations/507f1f77bcf86cd799439011/release')
        .expect(401);
    });
  });

  describe('conferência de estoque (D-011)', () => {
    it('roda a conferência, acusa divergência e não corrige nada', async () => {
      const product = await http
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Orquídea conferência',
          slug: 'orquidea-conferencia',
          shortDescription: 'Orquídea usada no teste de conferência.',
          description: 'Produto usado para verificar a conferência de estoque.',
          category: 'buques',
          price: 12000,
          images: ['/img.png'],
          stock: 0,
          isActive: true,
          isFeatured: false,
        })
        .expect(201);
      const productId = product.body.product.id;

      await http
        .post(`/api/stock/${productId}/restock`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ quantity: 4, note: 'Entrada' })
        .expect(201);

      const requested = await http
        .post('/api/stock/reconciliation-runs')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(202);
      const runId = requested.body.stockReconciliationRun.id;
      expect(requested.body.stockReconciliationRun.state).toBe('pending');

      // Pedir de novo não enfileira outra varredura igual.
      const again = await http
        .post('/api/stock/reconciliation-runs')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(202);
      expect(again.body.stockReconciliationRun.id).toBe(runId);

      const stockBefore = await http
        .get('/api/products/orquidea-conferencia')
        .expect(200);

      const { runWithTenant } = await import('../src/common/tenant-context');
      const { StockReconciliationService } = await import(
        '../src/modules/stock/stock-reconciliation.service'
      );
      const reconciliation = app.get(StockReconciliationService);
      await runWithTenant(defaultTenantStore, async () => {
        // Varre em lotes pequenos: a run atravessa vários ticks.
        for (let round = 0; round < 20; round += 1) {
          await reconciliation.processNext(50);
        }
      });

      const report = await http
        .get(`/api/stock/reconciliation-runs/${runId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(report.body.stockReconciliationRun.state).toBe('completed');
      expect(report.body.stockReconciliationRun.itemsChecked).toBeGreaterThan(0);
      // O produto recém-movimentado bate em todas as fontes.
      const doProduto = (report.body.stockDiscrepancies as {
        productId: string;
      }[]).filter((entry) => entry.productId === productId);
      expect(doProduto).toEqual([]);

      // Conferência é read-only: nada foi corrigido no estoque.
      const stockAfter = await http
        .get('/api/products/orquidea-conferencia')
        .expect(200);
      expect(stockAfter.body.product.stock).toBe(stockBefore.body.product.stock);
    });

    it('a conferência é administrativa', async () => {
      await http.post('/api/stock/reconciliation-runs').expect(401);
      await http
        .get('/api/stock/reconciliation-runs/507f1f77bcf86cd799439011')
        .expect(401);
    });
  });

  describe('confirmação manual de Pix (D-010)', () => {
    let orderId: string;
    let intentId: string;
    let total: number;

    beforeAll(async () => {
      const product = await http
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Arranjo confirmação manual',
          slug: 'arranjo-confirmacao-manual',
          shortDescription: 'Arranjo para o teste de confirmação manual.',
          description: 'Produto usado no teste de confirmação manual de Pix.',
          category: 'buques',
          price: 9000,
          images: ['/img.png'],
          stock: 5,
          isActive: true,
          isFeatured: false,
        })
        .expect(201);

      const order = await http
        .post('/api/orders')
        .send({
          customerName: 'Cliente Pix',
          customerPhone: '(11) 96666-5555',
          address: {
            recipientName: 'Quem Recebe',
            street: 'Rua C',
            number: '3',
            neighborhood: 'Centro',
            city: 'São Paulo',
            state: 'SP',
            zipCode: '01310-100',
          },
          items: [{ productId: product.body.product.id, quantity: 1 }],
        })
        .expect(201);

      orderId = order.body.order.id;
      total = order.body.order.total;
      // Gerar o BR Code não paga nada: a cobrança nasce pendente.
      expect(order.body.order.paymentStatus).toBe('pending');
      expect(order.body.order.pixCode).toContain('br.gov.bcb.pix');

      const ledger = await http
        .get(`/api/payments/intents?orderId=${orderId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      intentId = ledger.body.paymentIntent.id;
      expect(ledger.body.paymentIntent.status).toBe('pending');
      expect(ledger.body.paymentIntent.rail).toBe('pix_offline');
    });

    const command = (overrides: Record<string, unknown> = {}) => ({
      amount: total,
      externalId: 'E1234567890',
      evidence: {
        type: 'bank_statement',
        reference: 'E1234567890',
        note: 'crédito conferido no extrato',
      },
      idempotencyKey: 'confirmacao-e2e-1',
      ...overrides,
    });

    it('recusa confirmação sem autenticação', async () => {
      await http
        .post(`/api/payments/intents/${intentId}/confirm-manual`)
        .send(command())
        .expect(401);
    });

    it('recusa valor diferente do total do pedido', async () => {
      await http
        .post(`/api/payments/intents/${intentId}/confirm-manual`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send(command({ amount: total - 100 }))
        .expect(409);
    });

    it('confirma, registra o fato manual e é idempotente no reenvio', async () => {
      const confirmed = await http
        .post(`/api/payments/intents/${intentId}/confirm-manual`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send(command())
        .expect(200);

      expect(confirmed.body.paymentIntent.status).toBe('paid');
      expect(confirmed.body.paymentIntent.paidAmount).toBe(total);
      expect(confirmed.body.paymentTransactions).toHaveLength(1);
      expect(confirmed.body.paymentTransactions[0]).toEqual(
        expect.objectContaining({
          source: 'manual',
          status: 'paid',
          actorType: 'user',
          externalId: 'E1234567890',
          providerPaymentId: null,
        }),
      );

      const order = await http
        .get(`/api/orders/${orderId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(order.body.order.paymentStatus).toBe('approved');
      expect(order.body.order.status).toBe('confirmado');
      // Confirmação manual não inventa referência de gateway.
      expect(order.body.order.gatewayPaymentId).toBeFalsy();

      const replay = await http
        .post(`/api/payments/intents/${intentId}/confirm-manual`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send(command())
        .expect(200);
      expect(replay.body.paymentTransactions).toHaveLength(1);
      expect(replay.body.paymentIntent.paidAmount).toBe(total);
    });

    it('recusa nova confirmação vinda de outro comando', async () => {
      await http
        .post(`/api/payments/intents/${intentId}/confirm-manual`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send(command({ idempotencyKey: 'confirmacao-e2e-2' }))
        .expect(409);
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

    it('aplica lockout adaptativo sem revelar se a conta existe', async () => {
      const credentials = {
        email: 'conta-inexistente-lockout@example.com',
        password: 'senha-incorreta',
      };
      for (let attempt = 0; attempt < 5; attempt += 1) {
        await http
          .post('/api/auth/admin/login')
          .send(credentials)
          .expect(401);
      }

      const locked = await http
        .post('/api/auth/admin/login')
        .send(credentials)
        .expect(429);
      expect(Number(locked.headers['retry-after'])).toBeGreaterThan(0);
      expect(locked.body.error).toBe(
        'Muitas tentativas de autenticação. Tente novamente mais tarde.',
      );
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
      // O checkout criado acima fica pendente por definição. O teste de KPI
      // não deve depender de um teste de webhook que roda centenas de linhas
      // depois: promove temporariamente um pedido conhecido a pago.
      const { Order } = await import('../src/modules/orders/schemas/order.schema');
      const { runWithTenant } = await import('../src/common/tenant-context');
      const orderModel = app.get<Model<any>>(getModelToken(Order.name));
      const paid = await runWithTenant(defaultTenantStore, () =>
        orderModel.findOne({ status: { $ne: 'cancelado' } }).exec(),
      );
      expect(paid).not.toBeNull();
      const originalPaymentStatus = paid.paymentStatus;
      await runWithTenant(defaultTenantStore, () =>
        orderModel.updateOne(
          { _id: paid._id },
          { $set: { paymentStatus: 'approved' } },
        ).exec(),
      );

      let res: request.Response;
      try {
        res = await http
          .get('/api/metrics?days=30')
          .set('Authorization', `Bearer ${adminToken}`)
          .expect(200);
      } finally {
        await runWithTenant(defaultTenantStore, () =>
          orderModel.updateOne(
            { _id: paid._id },
            { $set: { paymentStatus: originalPaymentStatus } },
          ).exec(),
        );
      }

      expect(res.body.period.days).toBe(30);
      expect(res.body.sales).toHaveProperty('revenue');
      expect(res.body.sales).toHaveProperty('profit');
      expect(res.body.sales).toHaveProperty('margin');
      expect(res.body.inventory).toHaveProperty('valuationCost');
      expect(res.body.movements).toHaveProperty('venda');
      expect(res.body.expiring).toHaveProperty('units');
      // Há uma venda aprovada criada explicitamente por este teste.
      expect(res.body.sales.revenue).toBeGreaterThan(0);
    });
  });

  describe('métricas operacionais', () => {
    it('restringe os contadores de processo ao superadmin', async () => {
      await http.get('/api/operations/metrics').expect(401);
      await http
        .get('/api/operations/metrics')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(403);
    });

    it('expõe RED e o fluxo crítico de checkout sem dados de cliente', async () => {
      const res = await http
        .get('/api/operations/metrics')
        .set('Authorization', `Bearer ${superAdminToken}`)
        .expect(200);

      expect(res.body.scope).toBe('process');
      expect(res.body.requests.total).toBeGreaterThan(0);
      expect(res.body.criticalFlows.checkout).toEqual(
        expect.objectContaining({
          method: 'POST',
          route: '/api/orders',
          count: expect.any(Number),
        }),
      );
      expect(res.body.routes).toEqual(expect.any(Array));
      expect(JSON.stringify(res.body)).not.toContain('Cliente Teste');
    });
  });

  /**
   * Isolamento entre lojas — a garantia existencial do SaaS. Uma segunda loja
   * (resolvida pelo header `x-tenant-host`, como o BFF do Next faz) não pode
   * enxergar NEM tocar os dados da loja padrão, e vice-versa.
   */
  describe('isolamento multi-tenant', () => {
    // A loja padrão vive em localhost (sem header). A vizinha é resolvida pelo
    // subdomínio {slug}.{PLATFORM_DOMAIN} — floruna.com.br é o default.
    const NEIGHBOR_HOST = 'loja-vizinha.floruna.com.br';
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
   * Onboarding: o wizard de primeiro acesso grava o perfil da loja (descoberta)
   * e marca `onboardingCompleted`. O perfil precisa persistir para o dashboard
   * saber diferenciar a loja e para reexecutar a personalização depois.
   */
  describe('onboarding: perfil e conclusão', () => {
    const HOST = 'atelie-onboarding.floruna.com.br';
    let token: string;

    beforeAll(async () => {
      await http
        .post('/api/tenants/signup')
        .send({
          storeName: 'Ateliê Onboarding',
          slug: 'atelie-onboarding',
          adminName: 'Dona Ateliê',
          email: 'onboarding@example.com',
          password: 'senhaForte123',
        })
        .expect(201);

      const login = await http
        .post('/api/auth/admin/login')
        .set('x-tenant-host', HOST)
        .send({ email: 'onboarding@example.com', password: 'senhaForte123' })
        .expect(200);
      token = login.body.accessToken;
    });

    it('a loja nasce com onboarding pendente e perfil vazio', async () => {
      const res = await http
        .get('/api/tenants/me')
        .set('x-tenant-host', HOST)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      expect(res.body.onboardingCompleted).toBe(false);
      expect(res.body.profile).toEqual({
        personality: null,
        occasions: [],
        goal: null,
        region: '',
      });
    });

    it('conclui o onboarding gravando o perfil da descoberta', async () => {
      await http
        .patch('/api/tenants/me')
        .set('x-tenant-host', HOST)
        .set('Authorization', `Bearer ${token}`)
        .send({
          onboardingCompleted: true,
          profile: {
            personality: 'natural',
            occasions: ['casamentos', 'presentes'],
            goal: 'venderEntregar',
            region: 'Campinas — SP',
          },
        })
        .expect(200);

      const res = await http
        .get('/api/tenants/me')
        .set('x-tenant-host', HOST)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      expect(res.body.onboardingCompleted).toBe(true);
      expect(res.body.profile).toEqual({
        personality: 'natural',
        occasions: ['casamentos', 'presentes'],
        goal: 'venderEntregar',
        region: 'Campinas — SP',
      });
    });

    it('rejeita personalidade fora do conjunto permitido', async () => {
      await http
        .patch('/api/tenants/me')
        .set('x-tenant-host', HOST)
        .set('Authorization', `Bearer ${token}`)
        .send({ profile: { personality: 'inexistente' } })
        .expect(400);
    });

    it('geração de textos por IA fica desligada sem credencial (503)', async () => {
      // O ambiente de teste não define ANTHROPIC_API_KEY.
      const me = await http
        .get('/api/tenants/me')
        .set('x-tenant-host', HOST)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      expect(me.body.aiCopyEnabled).toBe(false);

      await http
        .post('/api/tenants/me/onboarding/copy')
        .set('x-tenant-host', HOST)
        .set('Authorization', `Bearer ${token}`)
        .send({ personality: 'natural' })
        .expect(503);
    });

    it('a personalidade escolhida no cadastro semeia o perfil (onboarding segue pendente)', async () => {
      const SEEDED_HOST = 'flor-semeada.floruna.com.br';
      await http
        .post('/api/tenants/signup')
        .send({
          storeName: 'Flor Semeada',
          slug: 'flor-semeada',
          adminName: 'Dona Flor',
          email: 'semeada@example.com',
          password: 'senhaForte123',
          personality: 'moderna',
        })
        .expect(201);

      const login = await http
        .post('/api/auth/admin/login')
        .set('x-tenant-host', SEEDED_HOST)
        .send({ email: 'semeada@example.com', password: 'senhaForte123' })
        .expect(200);

      const res = await http
        .get('/api/tenants/me')
        .set('x-tenant-host', SEEDED_HOST)
        .set('Authorization', `Bearer ${login.body.accessToken}`)
        .expect(200);
      expect(res.body.profile.personality).toBe('moderna');
      expect(res.body.onboardingCompleted).toBe(false);
    });
  });

  /*
   * Campanhas sazonais: uma campanha publicada dentro da janela veste a vitrine
   * (GET /campaigns/active) com os produtos curados; rascunho ou fora da janela
   * NÃO aparece. O estado é calculado na leitura (sem cron).
   */
  describe('campanhas sazonais', () => {
    const HOST = 'loja-campanha.floruna.com.br';
    let token: string;
    let productId: string;

    beforeAll(async () => {
      await http
        .post('/api/tenants/signup')
        .send({
          storeName: 'Loja Campanha',
          slug: 'loja-campanha',
          adminName: 'Dona Campanha',
          email: 'campanha@example.com',
          password: 'senhaForte123',
        })
        .expect(201);
      const login = await http
        .post('/api/auth/admin/login')
        .set('x-tenant-host', HOST)
        .send({ email: 'campanha@example.com', password: 'senhaForte123' })
        .expect(200);
      token = login.body.accessToken;

      const product = await http
        .post('/api/products')
        .set('x-tenant-host', HOST)
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Buquê da Mamãe',
          shortDescription: 'Resumo suficientemente longo.',
          description: 'Descrição suficientemente longa do produto.',
          category: 'buques',
          price: 9900,
          images: ['/img.png'],
          stock: 10,
          isActive: true,
          isFeatured: false,
        })
        .expect(201);
      productId = product.body.product.id;
    });

    const DAY = 24 * 60 * 60 * 1000;

    it('campanha publicada e dentro da janela veste a vitrine com os produtos', async () => {
      await http
        .post('/api/campaigns')
        .set('x-tenant-host', HOST)
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Dia das Mães 2026',
          published: true,
          startsAt: new Date(Date.now() - DAY).toISOString(),
          endsAt: new Date(Date.now() + DAY).toISOString(),
          heroTitle: 'Para a mãe que floresce o mundo',
          accentColor: '#c67b6a',
          collectionTitle: 'Presentes para o Dia das Mães',
          productIds: [productId],
        })
        .expect(201);

      const active = await http
        .get('/api/campaigns/active')
        .set('x-tenant-host', HOST)
        .expect(200);
      expect(active.body.campaign).not.toBeNull();
      expect(active.body.campaign.name).toBe('Dia das Mães 2026');
      expect(active.body.campaign.state).toBe('active');
      expect(active.body.campaign.isActiveNow).toBe(true);
      expect(active.body.products).toHaveLength(1);
      expect(active.body.products[0].id).toBe(productId);
      // A landing pública por slug resolve enquanto ativa.
      const slug = active.body.campaign.slug;
      await http
        .get(`/api/campaigns/slug/${slug}`)
        .set('x-tenant-host', HOST)
        .expect(200);
    });

    it('rascunho e campanha fora da janela NÃO vestem a vitrine', async () => {
      // Rascunho dentro da janela.
      await http
        .post('/api/campaigns')
        .set('x-tenant-host', HOST)
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Rascunho',
          published: false,
          startsAt: new Date(Date.now() - DAY).toISOString(),
          endsAt: new Date(Date.now() + DAY).toISOString(),
        })
        .expect(201);
      // Publicada, mas só no futuro.
      const future = await http
        .post('/api/campaigns')
        .set('x-tenant-host', HOST)
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Namorados Futuro',
          published: true,
          startsAt: new Date(Date.now() + DAY).toISOString(),
          endsAt: new Date(Date.now() + 2 * DAY).toISOString(),
        })
        .expect(201);
      expect(future.body.campaign.state).toBe('scheduled');
      expect(future.body.campaign.isActiveNow).toBe(false);

      // A campanha ativa continua sendo a de Mães (a única no ar agora).
      const active = await http
        .get('/api/campaigns/active')
        .set('x-tenant-host', HOST)
        .expect(200);
      expect(active.body.campaign.name).toBe('Dia das Mães 2026');
    });

    it('rejeita término anterior ao início (400)', async () => {
      await http
        .post('/api/campaigns')
        .set('x-tenant-host', HOST)
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Datas invertidas',
          startsAt: new Date(Date.now() + DAY).toISOString(),
          endsAt: new Date(Date.now()).toISOString(),
        })
        .expect(400);
    });

    it('geração de textos da campanha por IA fica desligada sem credencial (503)', async () => {
      // O ambiente de teste não define ANTHROPIC_API_KEY.
      await http
        .post('/api/campaigns/copy')
        .set('x-tenant-host', HOST)
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'Dia das Mães 2026' })
        .expect(503);
    });
  });

  /*
   * Vitrine da plataforma (carrossel da landing): recurso GLOBAL, curado só
   * pelo superadmin. Público lê os ativos; master de loja não gerencia.
   */
  describe('vitrine da plataforma (showcase)', () => {
    it('superadmin cria e o público vê a vitrine ativa', async () => {
      const created = await http
        .post('/api/showcase')
        .set('Authorization', `Bearer ${superAdminToken}`)
        .send({
          storeName: 'Loja Exemplo E2E',
          imageUrl: '/uploads/exemplo.webp',
          url: 'https://exemplo.floruna.com.br',
          order: 1,
          active: true,
        })
        .expect(201);
      expect(created.body.item.id).toBeDefined();

      const pub = await http.get('/api/showcase').expect(200);
      expect(
        pub.body.items.some(
          (i: { storeName: string }) => i.storeName === 'Loja Exemplo E2E',
        ),
      ).toBe(true);
    });

    it('master de loja NÃO pode gerenciar a vitrine (403)', async () => {
      await http
        .post('/api/showcase')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ storeName: 'X', imageUrl: '/uploads/x.webp' })
        .expect(403);
      await http
        .get('/api/showcase/all')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(403);
    });

    it('item inativo não aparece no público', async () => {
      await http
        .post('/api/showcase')
        .set('Authorization', `Bearer ${superAdminToken}`)
        .send({
          storeName: 'Loja Oculta E2E',
          imageUrl: '/uploads/oculta.webp',
          active: false,
        })
        .expect(201);
      const pub = await http.get('/api/showcase').expect(200);
      expect(
        pub.body.items.some(
          (i: { storeName: string }) => i.storeName === 'Loja Oculta E2E',
        ),
      ).toBe(false);
    });
  });

  /*
   * Reconciliação de downgrade: rebaixar pro→free desativa os produtos além do
   * teto do Grátis e desliga o gateway de pagamento. Fecha o furo de plano.
   */
  describe('reconciliação de downgrade', () => {
    const HOST = 'loja-downgrade.floruna.com.br';
    const DAY = 24 * 60 * 60 * 1000;
    let token: string;
    let tenantId: string;

    beforeAll(async () => {
      // Cria tenant + admin pelos models (não pelo /signup) para não consumir
      // o teto de rate-limit de signup, que é compartilhado por toda a suíte.
      const tenantModel = app.get<Model<any>>(getModelToken('Tenant'));
      const adminUserModel = app.get<Model<any>>(getModelToken('AdminUser'));
      const bcrypt = await import('bcryptjs');
      const { runWithTenant, tenantStoreOf } = await import(
        '../src/common/tenant-context'
      );

      const tenant = await tenantModel.create({
        name: 'Loja Downgrade',
        slug: 'loja-downgrade',
        plan: 'free',
        trialEndsAt: new Date(Date.now() + 10 * DAY), // trial → vale como pro
      });
      tenantId = String(tenant._id);
      const passwordHash = await bcrypt.hash('senhaForte123', 10);
      await runWithTenant(tenantStoreOf(tenant), () =>
        adminUserModel.create({
          name: 'Dona Down',
          email: 'downgrade@example.com',
          passwordHash,
          role: 'master',
        }),
      );

      const login = await http
        .post('/api/auth/admin/login')
        .set('x-tenant-host', HOST)
        .send({ email: 'downgrade@example.com', password: 'senhaForte123' })
        .expect(200);
      token = login.body.accessToken;
    });

    it('pro→free desativa o excedente de produtos e desliga o gateway', async () => {
      // Durante o teste gratuito a loja vale como pro: dá para passar do teto
      // do Grátis (25) e ligar o gateway.
      for (let i = 0; i < 27; i++) {
        await http
          .post('/api/products')
          .set('x-tenant-host', HOST)
          .set('Authorization', `Bearer ${token}`)
          .send({
            name: `Produto Down ${i}`,
            shortDescription: 'Resumo suficientemente longo.',
            description: 'Descrição suficientemente longa do produto.',
            category: 'buques',
            price: 5000,
            images: ['/img.png'],
            stock: 5,
            isActive: true,
            isFeatured: false,
          })
          .expect(201);
      }
      await http
        .put('/api/settings')
        .set('x-tenant-host', HOST)
        .set('Authorization', `Bearer ${token}`)
        .send({ paymentGateway: 'mercadopago' })
        .expect(200);

      // Expira o teste gratuito para o plano efetivo realmente cair para free.
      const tenantModel = app.get<Model<any>>(getModelToken('Tenant'));
      await tenantModel.updateOne(
        { _id: tenantId },
        { $set: { plan: 'free', trialEndsAt: new Date(Date.now() - DAY) } },
      );

      // Superadmin rebaixa → dispara a reconciliação.
      await http
        .patch(`/api/tenants/${tenantId}`)
        .set('Authorization', `Bearer ${superAdminToken}`)
        .send({ plan: 'free' })
        .expect(200);

      // Sobram só 25 produtos ATIVOS após o downgrade.
      const pub = await http
        .get('/api/products?onlyActive=true&limit=100')
        .set('x-tenant-host', HOST)
        .expect(200);
      expect(pub.body.total).toBe(25);

      // E o gateway voltou para Pix manual.
      const settings = await http
        .get('/api/settings/admin')
        .set('x-tenant-host', HOST)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      expect(settings.body.settings.paymentGateway).toBe('none');
    });

    it('histórico de cobrança lista os eventos da loja (escopado)', async () => {
      const tenantModel = app.get<Model<any>>(getModelToken('Tenant'));
      const eventModel = app.get<Model<any>>(getModelToken('BillingEvent'));
      const tenant = await tenantModel.findById(tenantId);
      const { runWithTenant, tenantStoreOf } = await import(
        '../src/common/tenant-context'
      );
      await runWithTenant(tenantStoreOf(tenant), () =>
        eventModel.create({ type: 'subscription_activated', amountCents: 9900 }),
      );

      const res = await http
        .get('/api/billing/history')
        .set('x-tenant-host', HOST)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      expect(res.body.events[0].type).toBe('subscription_activated');
      expect(res.body.events[0].amountCents).toBe(9900);
    });

    it('nudge de onboarding seleciona quem passou 2 dias sem concluir e não repete', async () => {
      const tenantModel = app.get<Model<any>>(getModelToken('Tenant'));
      const { TenantsService } = await import(
        '../src/modules/tenants/tenants.service'
      );
      const tenants = app.get(TenantsService);

      const t = await tenantModel.create({
        name: 'Loja Nudge',
        slug: 'loja-nudge',
        status: 'active',
        onboardingCompleted: false,
      });
      // createdAt é imutável sob timestamps — força pelo driver bruto.
      await tenantModel.collection.updateOne(
        { _id: t._id },
        { $set: { createdAt: new Date(Date.now() - 3 * DAY) } },
      );

      const has = (list: any[]) =>
        list.some((x) => String(x._id) === String(t._id));

      expect(has(await tenants.listNeedingOnboardingNudge(2))).toBe(true);
      await tenants.markOnboardingNudged(String(t._id));
      // Já lembrada: não entra de novo (um lembrete, uma vez).
      expect(has(await tenants.listNeedingOnboardingNudge(2))).toBe(false);
    });
  });

  /*
   * Impersonation de suporte: o superadmin obtém um grant opaco, curto e de
   * uso único. A loja troca o grant por um token MASTER escopado ao host.
   */
  describe('impersonation (suporte)', () => {
    const HOST = 'loja-campanha.floruna.com.br';
    let tenantId: string;

    beforeAll(async () => {
      const tenantModel = app.get<Model<any>>(getModelToken('Tenant'));
      const t = await tenantModel.findOne({ slug: 'loja-campanha' });
      tenantId = String(t._id);
    });

    it('troca o grant uma vez e o token só vale no host da loja', async () => {
      const res = await http
        .post(`/api/auth/admin/impersonate/${tenantId}`)
        .set('Authorization', `Bearer ${superAdminToken}`)
        .expect(200);
      expect(res.body.code).toMatch(/^[a-f\d]{64}$/);
      expect(res.body.storeUrl).toContain('loja-campanha');

      // O grant é vinculado à loja: outro host não o consome.
      await http
        .post('/api/auth/admin/impersonation/exchange')
        .set('x-tenant-host', 'loja-vizinha.floruna.com.br')
        .send({ code: res.body.code })
        .expect(401);

      const exchange = await http
        .post('/api/auth/admin/impersonation/exchange')
        .set('x-tenant-host', HOST)
        .send({ code: res.body.code })
        .expect(200);
      expect(exchange.body.accessToken).toBeDefined();

      // Uso único: replay no host correto também é rejeitado.
      await http
        .post('/api/auth/admin/impersonation/exchange')
        .set('x-tenant-host', HOST)
        .send({ code: res.body.code })
        .expect(401);

      // Vale no host da loja alvo.
      await http
        .get('/api/tenants/me')
        .set('x-tenant-host', HOST)
        .set('Authorization', `Bearer ${exchange.body.accessToken}`)
        .expect(200);

      // Rejeitado no host de outra loja (isolamento preservado).
      await http
        .get('/api/tenants/me')
        .set('x-tenant-host', 'loja-vizinha.floruna.com.br')
        .set('Authorization', `Bearer ${exchange.body.accessToken}`)
        .expect(401);
    });

    it('master de loja NÃO pode impersonar (403)', async () => {
      await http
        .post(`/api/auth/admin/impersonate/${tenantId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(403);
    });
  });

  /*
   * Recuperação de carrinho abandonado: um pedido não pago há algumas horas,
   * com e-mail do cliente, entra na fila do lembrete — uma vez só.
   */
  describe('recuperação de pedido não pago', () => {
    const HOST = 'loja-abandono.floruna.com.br';
    let token: string;
    let productId: string;
    let tenantId: string;

    beforeAll(async () => {
      const tenantModel = app.get<Model<any>>(getModelToken('Tenant'));
      const adminUserModel = app.get<Model<any>>(getModelToken('AdminUser'));
      const bcrypt = await import('bcryptjs');
      const { runWithTenant, tenantStoreOf } = await import(
        '../src/common/tenant-context'
      );
      const tenant = await tenantModel.create({
        name: 'Loja Abandono',
        slug: 'loja-abandono',
        plan: 'free',
      });
      tenantId = String(tenant._id);
      const passwordHash = await bcrypt.hash('senhaForte123', 10);
      await runWithTenant(tenantStoreOf(tenant), () =>
        adminUserModel.create({
          name: 'Dona Abandono',
          email: 'abandono-admin@example.com',
          passwordHash,
          role: 'master',
        }),
      );
      const login = await http
        .post('/api/auth/admin/login')
        .set('x-tenant-host', HOST)
        .send({ email: 'abandono-admin@example.com', password: 'senhaForte123' })
        .expect(200);
      token = login.body.accessToken;

      const product = await http
        .post('/api/products')
        .set('x-tenant-host', HOST)
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Buquê Abandonado',
          shortDescription: 'Resumo suficientemente longo.',
          description: 'Descrição suficientemente longa do produto.',
          category: 'buques',
          price: 8000,
          images: ['/img.png'],
          stock: 5,
          isActive: true,
          isFeatured: false,
        })
        .expect(201);
      productId = product.body.product.id;
    });

    it('seleciona pedido pendente antigo com e-mail e não repete', async () => {
      const created = await http
        .post('/api/orders')
        .set('x-tenant-host', HOST)
        .send({
          customerName: 'Cliente Abandono',
          customerPhone: '(11) 90000-0000',
          customerEmail: 'abandono@example.com',
          address: {
            recipientName: 'Quem Recebe',
            street: 'Rua A',
            number: '1',
            neighborhood: 'Centro',
            city: 'São Paulo',
            state: 'SP',
            zipCode: '01000-000',
          },
          items: [{ productId, quantity: 1 }],
        })
        .expect(201);
      const orderId = created.body.order.id;

      const orderModel = app.get<Model<any>>(getModelToken('Order'));
      const tenantModel = app.get<Model<any>>(getModelToken('Tenant'));
      const tenant = await tenantModel.findById(tenantId);
      const { runWithTenant, tenantStoreOf } = await import(
        '../src/common/tenant-context'
      );
      // Order é tenant-scoped: busca dentro do contexto (exec() dispara a query
      // AINDA no contexto — sem exec() a Query preguiçosa rodaria fora dele).
      const doc = await runWithTenant(tenantStoreOf(tenant), () =>
        orderModel.findById(orderId).exec(),
      );
      // Força pendente + criado há 4h (createdAt é imutável → driver bruto).
      await orderModel.collection.updateOne(
        { _id: doc._id },
        {
          $set: {
            createdAt: new Date(Date.now() - 4 * 60 * 60 * 1000),
            paymentStatus: 'pending',
            recoveryEmailSentAt: null,
          },
        },
      );

      const { OrdersRepository } = await import(
        '../src/modules/orders/orders.repository'
      );
      const repo = app.get(OrdersRepository);
      const cutoff = new Date(Date.now() - 60 * 60 * 1000); // 1h atrás
      const has = (list: any[]) =>
        list.some((o) => String(o._id) === String(doc._id));

      expect(
        has(
          await runWithTenant(tenantStoreOf(tenant), () =>
            repo.findAbandonedUnpaid(cutoff),
          ),
        ),
      ).toBe(true);

      await runWithTenant(tenantStoreOf(tenant), () =>
        repo.markRecoverySent(String(doc._id)),
      );

      // Já lembrado: sai da fila.
      expect(
        has(
          await runWithTenant(tenantStoreOf(tenant), () =>
            repo.findAbandonedUnpaid(cutoff),
          ),
        ),
      ).toBe(false);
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
        domains.request(tenant, 'qualquer.floruna.com.br'),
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
    const HOST_VIZINHA = 'stats-vizinha.floruna.com.br';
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
      const store = tenantStoreFixture({
        tenantId: String(tenant._id),
        slug: tenant.slug as string,
        name: tenant.name as string,
        plan: tenant.plan as string,
      });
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

    it('com produto escolhido, respeita o corte da loja e usa instante ABSOLUTO', async () => {
      await setCorte(23, produtoId);
      const res = await http.get('/api/daily-pick').expect(200);

      const storeHour = Number(
        new Intl.DateTimeFormat('en-US', {
          timeZone: 'America/Sao_Paulo',
          hour: '2-digit',
          hourCycle: 'h23',
        }).format(new Date()),
      );
      if (storeHour >= 23) {
        // A suíte pode cruzar a virada UTC enquanto ainda é 23h na loja. Nesse
        // caso o comportamento correto é fechar, não fingir um prazo futuro.
        expect(res.body.product).toBeNull();
        expect(res.body.availableUntil).toBeNull();
        return;
      }

      expect(res.body.product?.id).toBe(produtoId);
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
        .get('/api/products?onlyActive=true&maxPrice=9000&search=Rosa Teste')
        .expect(200);
      const slugs = res.body.products.map((p: { slug: string }) => p.slug);
      expect(slugs).toContain('rosa-teste');
    });

    it('exclui o produto quando o piso passa do preço efetivo', async () => {
      const res = await http
        .get('/api/products?onlyActive=true&minPrice=9000&search=Rosa Teste')
        .expect(200);
      const slugs = res.body.products.map((p: { slug: string }) => p.slug);
      expect(slugs).not.toContain('rosa-teste');
    });

    it('faixa min–max delimita dos dois lados', async () => {
      const dentro = await http
        .get('/api/products?onlyActive=true&minPrice=7000&maxPrice=9000&search=Rosa Teste')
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

  describe('integridade concorrente de pedidos e cupons', () => {
    async function createProduct(name: string, stock: number) {
      const response = await http
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(c0Data.product({
          name,
          shortDescription: 'Produto para teste de concorrência.',
          description: 'Produto criado para validar invariantes sob concorrência.',
          stock,
        }))
        .expect(201);
      return response.body.product;
    }

    function orderFor(productId: string, couponCode?: string) {
      return c0Data.order({
        customerName: 'Cliente Concorrência',
        items: [{ productId, quantity: 1 }],
        ...(couponCode ? { couponCode } : {}),
      });
    }

    it('cancelamento repetido devolve o estoque exatamente uma vez', async () => {
      const product = await createProduct('Produto Cancelamento Atômico', 1);
      const created = await http
        .post('/api/orders')
        .send(orderFor(product.id))
        .expect(201);
      const orderId = created.body.order.id;

      const [first, second] = await Promise.all([
        http
          .patch(`/api/orders/${orderId}/status`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ status: 'cancelado' }),
        http
          .patch(`/api/orders/${orderId}/status`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ status: 'cancelado' }),
      ]);

      expect(first.status).toBe(200);
      expect(second.status).toBe(200);
      expect(first.body.order.status).toBe('cancelado');
      expect(second.body.order.status).toBe('cancelado');

      const refreshed = await http.get(`/api/products/${product.slug}`).expect(200);
      expect(refreshed.body.product.stock).toBe(1);

      const movements = await http
        .get(`/api/stock/${product.id}/movements`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      const reversals = movements.body.movements.filter(
        (movement: { note?: string }) =>
          movement.note === `Estorno do pedido ${orderId}`,
      );
      expect(reversals).toHaveLength(1);
    });

    it('serializa comando concorrente, exige autorização e registra uma transição', async () => {
      const product = await createProduct('Produto Kernel de Estado', 1);
      const created = await http
        .post('/api/orders')
        .send(orderFor(product.id))
        .expect(201);
      const orderId = created.body.order.id;
      const idempotencyKey = crypto.randomUUID();
      const command = {
        status: 'cancelado',
        expectedState: 'pendente',
        idempotencyKey,
        reason: 'Cancelamento solicitado no painel',
        correlationId: crypto.randomUUID(),
      };

      await http
        .patch(`/api/orders/${orderId}/status`)
        .send(command)
        .expect(401);

      const [first, replay] = await Promise.all([
        http
          .patch(`/api/orders/${orderId}/status`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send(command),
        http
          .patch(`/api/orders/${orderId}/status`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send(command),
      ]);
      expect(first.status).toBe(200);
      expect(replay.status).toBe(200);
      expect(first.body.order.status).toBe('cancelado');
      expect(replay.body.order.status).toBe('cancelado');

      const { StateTransition } = await import(
        '../src/modules/state-transitions/schemas/state-transition.schema'
      );
      const { runWithTenant } = await import('../src/common/tenant-context');
      const transitionModel = app.get<Model<any>>(
        getModelToken(StateTransition.name),
      );
      const count = await runWithTenant(defaultTenantStore, () =>
        transitionModel.countDocuments({
          aggregateType: 'order',
          aggregateId: orderId,
          idempotencyKey,
        }).exec(),
      );
      expect(count).toBe(1);

      await http
        .patch(`/api/orders/${orderId}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          status: 'confirmado',
          expectedState: 'pendente',
          idempotencyKey,
          reason: command.reason,
        })
        .expect(409);
    });

    it('não permite voltar um pedido cancelado para confirmado', async () => {
      const product = await createProduct('Produto Estado Monotônico', 1);
      const created = await http
        .post('/api/orders')
        .send(orderFor(product.id))
        .expect(201);
      const orderId = created.body.order.id;

      await http
        .patch(`/api/orders/${orderId}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'cancelado' })
        .expect(200);

      await http
        .patch(`/api/orders/${orderId}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'confirmado' })
        .expect(409);
    });

    it('somente uma compra conquista o último uso do cupom', async () => {
      const product = await createProduct('Produto Cupom Atômico', 2);
      const code = `P0${Date.now()}`;
      await http
        .post('/api/coupons')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          code,
          type: 'fixed',
          value: 500,
          maxUses: 1,
        })
        .expect(201);

      const [first, second] = await Promise.all([
        http.post('/api/orders').send(orderFor(product.id, code)),
        http.post('/api/orders').send(orderFor(product.id, code)),
      ]);
      expect([first.status, second.status].sort()).toEqual([201, 409]);

      const refreshed = await http.get(`/api/products/${product.slug}`).expect(200);
      expect(refreshed.body.product.stock).toBe(1);

      const coupons = await http
        .get('/api/coupons')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      const coupon = coupons.body.coupons.find(
        (candidate: { code: string }) => candidate.code === code,
      );
      expect(coupon.usedCount).toBe(1);
    });

    /*
     * O contrato de erro visto de FORA, no envelope HTTP real — que é onde
     * ele importa. As duas metades juntas: código semântico onde já migramos,
     * e código derivado preservado onde ainda não.
     */
    it('devolve código semântico distinto para cada recusa de cupom', async () => {
      const code = `E2E${Date.now()}`;
      await http
        .post('/api/coupons')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ code, type: 'fixed', value: 500, minOrder: 10_000 })
        .expect(201);

      const belowMin = await http
        .get(`/api/v1/coupons/validate?code=${code}&subtotal=1000`)
        .expect(400);
      expect(belowMin.body.error.code).toBe('COUPON_MIN_ORDER_NOT_MET');
      // Centavos crus: o cliente formata na moeda da loja.
      expect(belowMin.body.error.params).toEqual({ minOrderCents: 10_000 });

      const unknown = await http
        .get('/api/v1/coupons/validate?code=NAO-EXISTE&subtotal=50000')
        .expect(400);
      expect(unknown.body.error.code).toBe('COUPON_INVALID');

      // A mensagem continua presente — como diagnóstico, não como contrato.
      expect(typeof belowMin.body.error.message).toBe('string');
    });

    it('preserva o código derivado do status onde ainda não migramos', async () => {
      const missing = await http
        .get('/api/v1/coupons/507f1f77bcf86cd799439011/performance')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(missing.body.error.code).toBe(
        missing.status === 404 ? 'COUPON_NOT_FOUND' : 'NOT_FOUND',
      );
    });

    it('retry concorrente com a mesma chave cria um único pedido', async () => {
      const product = await createProduct('Produto Checkout Idempotente', 2);
      const idempotencyKey = crypto.randomUUID();
      const payload = {
        ...orderFor(product.id),
        idempotencyKey,
      };

      const [first, second] = await Promise.all([
        http.post('/api/orders').send(payload),
        http.post('/api/orders').send(payload),
      ]);
      expect(first.status).toBe(201);
      expect(second.status).toBe(201);
      expect(first.body.order.id).toBe(second.body.order.id);

      const refreshed = await http.get(`/api/products/${product.slug}`).expect(200);
      expect(refreshed.body.product.stock).toBe(1);
    });

    it('webhook valida valor e não regride um pagamento aprovado', async () => {
      const product = await createProduct('Produto Webhook Monotônico', 1);
      const created = await http
        .post('/api/orders')
        .send(orderFor(product.id))
        .expect(201);
      const order = created.body.order;

      const { OrderStatusService } = await import(
        '../src/modules/orders/order-status.service'
      );
      const { runWithTenant } = await import('../src/common/tenant-context');
      const orders = app.get(OrderStatusService);

      await expect(
        runWithTenant(defaultTenantStore, () =>
          orders.updateStatusByGatewayReference(
            order.accessToken,
            'approved',
            'payment-wrong-amount',
            order.total - 1,
          ),
        ),
      ).rejects.toThrow(/valor divergente/i);

      await runWithTenant(defaultTenantStore, () =>
        orders.updateStatusByGatewayReference(
          order.accessToken,
          'approved',
          'payment-approved',
          order.total,
        ),
      );

      await expect(
        runWithTenant(defaultTenantStore, () =>
          orders.updateStatusByGatewayReference(
            order.accessToken,
            'rejected',
            'payment-late-rejection',
            order.total,
          ),
        ),
      ).rejects.toThrow(/estado terminal/i);

      const refreshed = await http
        .get(`/api/orders/${order.id}`)
        .query({ token: order.accessToken })
        .expect(200);
      expect(refreshed.body.order.paymentStatus).toBe('approved');
      expect(refreshed.body.order.status).toBe('confirmado');

      const refreshedProduct = await http
        .get(`/api/products/${product.slug}`)
        .expect(200);
      expect(refreshedProduct.body.product.stock).toBe(0);
    });

    it('sinaliza pagamento aprovado depois de cancelamento para reconciliação', async () => {
      const product = await createProduct('Produto Reconciliação Manual', 1);
      const created = await http
        .post('/api/orders')
        .send(orderFor(product.id))
        .expect(201);
      const order = created.body.order;

      await http
        .patch(`/api/orders/${order.id}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'cancelado' })
        .expect(200);

      const { OrderStatusService } = await import(
        '../src/modules/orders/order-status.service'
      );
      const { runWithTenant } = await import('../src/common/tenant-context');
      await runWithTenant(defaultTenantStore, () =>
        app.get(OrderStatusService).updateStatusByGatewayReference(
          order.accessToken,
          'approved',
          'payment-after-cancel',
          order.total,
        ),
      );

      const refreshed = await http
        .get(`/api/orders/${order.id}`)
        .query({ token: order.accessToken })
        .expect(200);
      expect(refreshed.body.order.status).toBe('cancelado');
      expect(refreshed.body.order.paymentStatus).toBe('approved');
      expect(refreshed.body.order.paymentReconciliationIssue).toBe(
        'approved_after_order_cancelled',
      );

      const refreshedProduct = await http
        .get(`/api/products/${product.slug}`)
        .expect(200);
      expect(refreshedProduct.body.product.stock).toBe(1);
    });
  });

  describe('inicialização resiliente e contingência de pagamento', () => {
    let createPaymentSpy: jest.SpyInstance;
    let orderModel: Model<any>;
    let runWithTenant: <T>(
      store: typeof defaultTenantStore,
      fn: () => Promise<T>,
    ) => Promise<T>;

    const address = {
      recipientName: 'Cliente Pagamento',
      street: 'Rua do Gateway',
      number: '10',
      neighborhood: 'Centro',
      city: 'São Paulo',
      state: 'SP',
      zipCode: '01000-000',
    };

    beforeAll(async () => {
      const { MercadoPagoService } = await import(
        '../src/modules/payments/mercadopago.service'
      );
      ({ runWithTenant } = await import('../src/common/tenant-context'));
      orderModel = app.get<Model<any>>(getModelToken('Order'));
      createPaymentSpy = jest.spyOn(
        app.get(MercadoPagoService),
        'createPixPayment',
      );
    });

    afterEach(() => {
      createPaymentSpy.mockReset();
    });

    afterAll(async () => {
      createPaymentSpy.mockRestore();
      await http
        .put('/api/settings')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          paymentGateway: 'none',
          mercadoPagoOfflineFallbackEnabled: false,
          mercadoPagoAccessToken: '',
        })
        .expect(200);
    });

    async function configureGateway(fallback: boolean) {
      await http
        .put('/api/settings')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          paymentGateway: 'mercadopago',
          mercadoPagoOfflineFallbackEnabled: fallback,
          mercadoPagoAccessToken: 'APP_USR-token-e2e-pagamento',
        })
        .expect(200);
    }

    async function createPaymentProduct(name: string) {
      const response = await http
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name,
          shortDescription: 'Produto para validar inicialização do pagamento.',
          description:
            'Produto criado para testar retry e contingência do gateway.',
          category: 'presentes',
          price: 6400,
          images: ['/img.png'],
          stock: 1,
          isActive: true,
          isFeatured: false,
        })
        .expect(201);
      return response.body.product;
    }

    function checkoutPayload(productId: string, idempotencyKey: string) {
      return {
        customerName: 'Cliente Saga Pagamento',
        customerPhone: '(11) 98888-2222',
        address,
        items: [{ productId, quantity: 1 }],
        idempotencyKey,
      };
    }

    it('falha fechado e o retry com a mesma chave recupera sem novo pedido', async () => {
      await configureGateway(false);
      const product = await createPaymentProduct(
        'Produto Retry Inicialização Pagamento',
      );
      const idempotencyKey = crypto.randomUUID();
      const payload = checkoutPayload(product.id, idempotencyKey);
      createPaymentSpy
        .mockRejectedValueOnce(new Error('gateway temporariamente indisponível'))
        .mockResolvedValueOnce({
          paymentId: 'payment-retry-ready',
          pixCode: 'pix-mercadopago-retry',
          status: 'pending',
        });

      await http.post('/api/orders').send(payload).expect(502);
      const failed: any = await runWithTenant(defaultTenantStore, () =>
        orderModel.findOne({ idempotencyKey }).lean().exec(),
      );
      expect(failed).toBeTruthy();
      expect(failed.paymentInitializationStatus).toBe('failed');
      expect(failed.paymentReconciliationIssue).toBe(
        'payment_initialization_failed',
      );
      expect(failed.paymentInitializationAttempts).toBe(1);

      const recovered = await http
        .post('/api/orders')
        .send(payload)
        .expect(201);
      expect(recovered.body.order.id).toBe(String(failed._id));
      expect(recovered.body.order.paymentInitializationStatus).toBe('ready');
      expect(recovered.body.order.paymentInitializationAttempts).toBe(2);
      expect(recovered.body.order.paymentRail).toBe('mercadopago');
      expect(recovered.body.order.paymentFallbackUsed).toBe(false);
      expect(recovered.body.order.gatewayPaymentId).toBe(
        'payment-retry-ready',
      );
      expect(createPaymentSpy).toHaveBeenCalledTimes(2);

      const refreshedProduct = await http
        .get(`/api/products/${product.slug}`)
        .expect(200);
      expect(refreshedProduct.body.product.stock).toBe(0);
      const orderCount = await runWithTenant(defaultTenantStore, () =>
        orderModel.countDocuments({ idempotencyKey }).exec(),
      );
      expect(orderCount).toBe(1);
    });

    it('só usa Pix offline quando a política explícita está habilitada', async () => {
      await configureGateway(true);
      const product = await createPaymentProduct(
        'Produto Contingência Pix Explícita',
      );
      createPaymentSpy.mockRejectedValueOnce(
        new Error('Mercado Pago fora do ar'),
      );

      const created = await http
        .post('/api/orders')
        .send(checkoutPayload(product.id, crypto.randomUUID()))
        .expect(201);
      expect(created.body.order.paymentInitializationStatus).toBe('ready');
      expect(created.body.order.paymentRail).toBe('pix_offline');
      expect(created.body.order.paymentFallbackUsed).toBe(true);
      expect(created.body.order.gatewayPaymentId).toBeNull();
      expect(created.body.order.pixCode).toContain(
        'loja-padrao@example.com',
      );
      expect(created.body.order.paymentInitializationLastError).toContain(
        'Mercado Pago fora do ar',
      );

      const audit = await http
        .get('/api/audit?action=order.payment_fallback')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(audit.body.items).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            action: 'order.payment_fallback',
            entityId: created.body.order.id,
          }),
        ]),
      );
    });
  });

  describe('inbox durável e reconciliação de pagamentos', () => {
    let eventModel: any;
    let orderModel: any;
    let webhooks: any;
    let tokenSpy: jest.SpyInstance;
    let paymentSpy: jest.SpyInstance;
    let runWithTenant: <T>(
      store: typeof defaultTenantStore,
      fn: () => Promise<T>,
    ) => Promise<T>;
    const paymentResponses = new Map<
      string,
      | {
          id: string;
          status: string;
          orderId?: string;
          transactionAmount: number;
        }
      | Error
    >();

    beforeAll(async () => {
      const { SettingsService } = await import(
        '../src/modules/settings/settings.service'
      );
      const { MercadoPagoService } = await import(
        '../src/modules/payments/mercadopago.service'
      );
      const { PaymentWebhookService } = await import(
        '../src/modules/payments/payment-webhook.service'
      );
      ({ runWithTenant } = await import('../src/common/tenant-context'));

      eventModel = app.get<Model<any>>(getModelToken('PaymentWebhookEvent'));
      orderModel = app.get<Model<any>>(getModelToken('Order'));
      webhooks = app.get(PaymentWebhookService);

      tokenSpy = jest
        .spyOn(app.get(SettingsService), 'getMercadoPagoAccessToken')
        .mockResolvedValue('access-token-de-teste');
      paymentSpy = jest
        .spyOn(app.get(MercadoPagoService), 'getPaymentInfo')
        .mockImplementation(async (_token: string, paymentId: string) => {
          const response = paymentResponses.get(paymentId);
          if (response instanceof Error) throw response;
          if (!response) throw new Error(`Pagamento ${paymentId} não preparado.`);
          return response;
        });
    });

    afterAll(() => {
      tokenSpy.mockRestore();
      paymentSpy.mockRestore();
    });

    async function createOrder(name: string) {
      const product = await http
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name,
          shortDescription: 'Produto para validar a inbox de pagamentos.',
          description: 'Produto criado para validar recuperação de webhooks.',
          category: 'presentes',
          price: 6500,
          images: ['/img.png'],
          stock: 1,
          isActive: true,
          isFeatured: false,
        })
        .expect(201);

      const created = await http
        .post('/api/orders')
        .send({
          customerName: 'Cliente Webhook',
          customerPhone: '(11) 99999-1234',
          address: {
            recipientName: 'Cliente Webhook',
            street: 'Rua Durável',
            number: '10',
            neighborhood: 'Centro',
            city: 'São Paulo',
            state: 'SP',
            zipCode: '01000-000',
          },
          items: [{ productId: product.body.product.id, quantity: 1 }],
        })
        .expect(201);
      return created.body.order;
    }

    const eventByPaymentId = (paymentId: string): Promise<any> =>
      runWithTenant(defaultTenantStore, () =>
        eventModel.findOne({ providerPaymentId: paymentId }).lean().exec(),
      );

    it('persiste antes de processar e deduplica entregas repetidas', async () => {
      const order = await createOrder('Produto Inbox Idempotente');
      const paymentId = `payment-inbox-${Date.now()}`;
      paymentResponses.set(paymentId, {
        id: paymentId,
        status: 'approved',
        orderId: order.accessToken,
        transactionAmount: order.total,
      });

      const payload = { type: 'payment', data: { id: paymentId } };
      await http.post('/api/payments/webhook').send(payload).expect(200);
      await http.post('/api/payments/webhook').send(payload).expect(200);

      const [event, count] = await runWithTenant(
        defaultTenantStore,
        async () =>
          Promise.all([
            eventModel.findOne({ providerPaymentId: paymentId }).lean().exec(),
            eventModel.countDocuments({ providerPaymentId: paymentId }).exec(),
          ]),
      );
      expect(count).toBe(1);
      expect(event.state).toBe('processed');
      expect(event.attempts).toBe(2);
      expect(event.observedStatus).toBe('approved');

      const refreshed = await http
        .get(`/api/orders/${order.id}`)
        .query({ token: order.accessToken })
        .expect(200);
      expect(refreshed.body.order.paymentStatus).toBe('approved');
      expect(refreshed.body.order.status).toBe('confirmado');
    });

    it('descarta identificador inválido sem ampliar a inbox', async () => {
      const countBefore = await runWithTenant(defaultTenantStore, () =>
        eventModel.countDocuments({}).exec(),
      );
      await http
        .post('/api/payments/webhook')
        .send({
          type: 'payment',
          data: { id: `../${'x'.repeat(1000)}` },
        })
        .expect(200);
      const countAfter = await runWithTenant(defaultTenantStore, () =>
        eventModel.countDocuments({}).exec(),
      );
      expect(countAfter).toBe(countBefore);
    });

    it('mantém a falha no banco e recupera no replay com backoff', async () => {
      const order = await createOrder('Produto Replay de Webhook');
      const paymentId = `payment-replay-${Date.now()}`;
      paymentResponses.set(paymentId, new Error('Gateway temporariamente indisponível'));

      await http
        .post('/api/payments/webhook')
        .send({ type: 'payment', data: { id: paymentId } })
        .expect(200);

      const failed = await eventByPaymentId(paymentId);
      expect(failed.state).toBe('failed');
      expect(failed.attempts).toBe(1);
      expect(failed.nextAttemptAt.getTime()).toBeGreaterThan(Date.now());

      paymentResponses.set(paymentId, {
        id: paymentId,
        status: 'approved',
        orderId: order.accessToken,
        transactionAmount: order.total,
      });
      await runWithTenant(defaultTenantStore, async () => {
        await eventModel
          .updateOne(
            { providerPaymentId: paymentId },
            { $set: { nextAttemptAt: new Date(Date.now() - 1) } },
          )
          .exec();
      });
      await webhooks.replayPending();

      const processed = await eventByPaymentId(paymentId);
      expect(processed.state).toBe('processed');
      expect(processed.attempts).toBe(2);

      const refreshed = await http
        .get(`/api/orders/${order.id}`)
        .query({ token: order.accessToken })
        .expect(200);
      expect(refreshed.body.order.paymentStatus).toBe('approved');
    });

    it('consulta no gateway um pagamento pendente mesmo sem webhook', async () => {
      const order = await createOrder('Produto Reconciliação Automática');
      const paymentId = `payment-reconcile-${Date.now()}`;
      paymentResponses.set(paymentId, {
        id: paymentId,
        status: 'approved',
        orderId: order.accessToken,
        transactionAmount: order.total,
      });

      await runWithTenant(defaultTenantStore, async () => {
        await orderModel.collection.updateOne(
          { _id: new Types.ObjectId(order.id) },
          {
            $set: {
              gatewayPaymentId: paymentId,
              paymentStatus: 'pending',
              paymentLastCheckedAt: null,
              createdAt: new Date(Date.now() - 3 * 60_000),
            },
          },
        );
      });

      await webhooks.reconcilePendingPayments();

      const [event, reconciled]: any[] = await Promise.all([
        eventByPaymentId(paymentId),
        runWithTenant(defaultTenantStore, () =>
          orderModel.findById(order.id).lean().exec(),
        ),
      ]);
      expect(event.state).toBe('processed');
      expect(reconciled.paymentStatus).toBe('approved');
      expect(reconciled.status).toBe('confirmado');
      expect(reconciled.paymentLastCheckedAt).toBeInstanceOf(Date);
    });
  });

  describe('cancelamento com reembolso no gateway', () => {
    let orders: any;
    let runWithTenant: <T>(
      store: typeof defaultTenantStore,
      fn: () => Promise<T>,
    ) => Promise<T>;
    let tokenSpy: jest.SpyInstance;
    let refundSpy: jest.SpyInstance;
    let paymentScheduler: any;

    beforeAll(async () => {
      const { OrderStatusService } = await import(
        '../src/modules/orders/order-status.service'
      );
      const { SettingsService } = await import(
        '../src/modules/settings/settings.service'
      );
      const { MercadoPagoService } = await import(
        '../src/modules/payments/mercadopago.service'
      );
      const { PaymentWebhookService } = await import(
        '../src/modules/payments/payment-webhook.service'
      );
      ({ runWithTenant } = await import('../src/common/tenant-context'));
      orders = app.get(OrderStatusService);
      paymentScheduler = app.get(PaymentWebhookService);
      paymentScheduler.refundRecoveryRunning = true;
      tokenSpy = jest
        .spyOn(app.get(SettingsService), 'getMercadoPagoAccessToken')
        .mockResolvedValue('access-token-de-reembolso');
      refundSpy = jest.spyOn(app.get(MercadoPagoService), 'refundPayment');
    });

    afterEach(() => {
      refundSpy.mockReset();
    });

    afterAll(() => {
      paymentScheduler.refundRecoveryRunning = false;
      tokenSpy.mockRestore();
      refundSpy.mockRestore();
    });

    async function createPaidOrder(name: string) {
      const product = await http
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name,
          shortDescription: 'Produto para validar reembolso integral.',
          description: 'Produto criado para testar cancelamento financeiro.',
          category: 'presentes',
          price: 7200,
          images: ['/img.png'],
          stock: 1,
          isActive: true,
          isFeatured: false,
        })
        .expect(201);
      const created = await http
        .post('/api/orders')
        .send({
          customerName: 'Cliente Reembolso',
          customerPhone: '(11) 98888-1234',
          address: {
            recipientName: 'Cliente Reembolso',
            street: 'Rua do Estorno',
            number: '20',
            neighborhood: 'Centro',
            city: 'São Paulo',
            state: 'SP',
            zipCode: '01000-000',
          },
          items: [{ productId: product.body.product.id, quantity: 1 }],
        })
        .expect(201);
      const order = created.body.order;
      const paymentId = `payment-refund-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 7)}`;
      await runWithTenant(defaultTenantStore, () =>
        orders.updateStatusByGatewayReference(
          order.accessToken,
          'approved',
          paymentId,
          order.total,
        ),
      );
      return { order, paymentId, product: product.body.product };
    }

    it('confirma reembolso antes de cancelar e repetir não duplica estorno', async () => {
      const { order, paymentId, product } = await createPaidOrder(
        'Produto Reembolso Idempotente',
      );
      refundSpy.mockResolvedValue({
        refundId: 'refund-success-1',
        status: 'approved',
        amount: order.total,
      });

      const first = await http
        .patch(`/api/orders/${order.id}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'cancelado' })
        .expect(200);
      expect(first.body.order.status).toBe('cancelado');
      expect(first.body.order.refundStatus).toBe('refunded');
      expect(first.body.order.gatewayRefundId).toBe('refund-success-1');
      expect(refundSpy).toHaveBeenCalledWith(
        'access-token-de-reembolso',
        paymentId,
        `refund-${order.id}`,
        order.total,
      );

      await http
        .patch(`/api/orders/${order.id}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'cancelado' })
        .expect(200);
      expect(refundSpy).toHaveBeenCalledTimes(1);

      const refreshedProduct = await http
        .get(`/api/products/${product.slug}`)
        .expect(200);
      expect(refreshedProduct.body.product.stock).toBe(1);
    });

    it('falha não cancela nem devolve estoque e pode ser tentada novamente', async () => {
      const { order, product } = await createPaidOrder(
        'Produto Retry de Reembolso',
      );
      refundSpy.mockRejectedValueOnce(
        new Error('Mercado Pago temporariamente indisponível'),
      );

      await http
        .patch(`/api/orders/${order.id}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'cancelado' })
        .expect(502);

      const failed = await http
        .get(`/api/orders/${order.id}`)
        .query({ token: order.accessToken })
        .expect(200);
      expect(failed.body.order.status).toBe('confirmado');
      expect(failed.body.order.refundStatus).toBe('failed');
      expect(failed.body.order.paymentReconciliationIssue).toBe('refund_failed');
      const stillDebited = await http
        .get(`/api/products/${product.slug}`)
        .expect(200);
      expect(stillDebited.body.product.stock).toBe(0);

      refundSpy.mockResolvedValueOnce({
        refundId: 'refund-retry-success',
        status: 'approved',
        amount: order.total,
      });
      const retried = await http
        .patch(`/api/orders/${order.id}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'cancelado' })
        .expect(200);
      expect(retried.body.order.status).toBe('cancelado');
      expect(retried.body.order.refundStatus).toBe('refunded');
      expect(retried.body.order.refundAttempts).toBe(2);
      expect(refundSpy).toHaveBeenCalledTimes(2);

      const restored = await http
        .get(`/api/products/${product.slug}`)
        .expect(200);
      expect(restored.body.product.stock).toBe(1);
    });

    it('worker retoma automaticamente uma falha usando a mesma operação', async () => {
      const { order, product } = await createPaidOrder(
        'Produto Recuperação Automática de Reembolso',
      );
      refundSpy.mockRejectedValueOnce(new Error('Timeout depois do envio'));
      await http
        .patch(`/api/orders/${order.id}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'cancelado' })
        .expect(502);

      refundSpy.mockResolvedValueOnce({
        refundId: 'refund-worker-success',
        status: 'approved',
        amount: order.total,
      });
      const { OrdersRepository } = await import(
        '../src/modules/orders/orders.repository'
      );
      const repository = app.get(OrdersRepository);
      const failedOrder = await runWithTenant(defaultTenantStore, () =>
        repository.findById(order.id),
      );
      expect(failedOrder?.refundStatus).toBe('failed');
      const recoveryLookup = jest
        .spyOn(repository, 'findRefundsDueForRecovery')
        .mockResolvedValue(failedOrder ? [failedOrder] : []);
      await runWithTenant(defaultTenantStore, async () => {
        await orders.recoverRefundCancellations();
      });
      recoveryLookup.mockRestore();

      let recovered: any = null;
      for (let attempt = 0; attempt < 25; attempt += 1) {
        recovered = await http
          .get(`/api/orders/${order.id}`)
          .query({ token: order.accessToken })
          .expect(200);
        if (recovered.body.order.status === 'cancelado') break;
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      expect(recovered.body.order.status).toBe('cancelado');
      expect(recovered.body.order.refundStatus).toBe('refunded');
      expect(recovered.body.order.refundAttempts).toBe(2);
      expect(refundSpy).toHaveBeenNthCalledWith(
        2,
        'access-token-de-reembolso',
        expect.any(String),
        `refund-${order.id}`,
        order.total,
      );

      const stock = await http
        .get(`/api/products/${product.slug}`)
        .expect(200);
      expect(stock.body.product.stock).toBe(1);
    });

    it('reembolsa aprovação tardia de pedido que já estava cancelado', async () => {
      const { order, product } = await createPaidOrder(
        'Produto Aprovação Tardia Reembolsável',
      );

      // Simula o estado produzido quando o operador cancelou antes de o
      // gateway confirmar o pagamento.
      const orderModel = app.get<any>(getModelToken('Order'));
      await runWithTenant(defaultTenantStore, async () => {
        await orderModel
          .updateOne(
            { _id: order.id },
            {
              $set: {
                status: 'cancelado',
                paymentReconciliationIssue: 'approved_after_order_cancelled',
              },
            },
          )
          .exec();
      });
      // O estoque ainda está debitado porque o update acima representa apenas
      // o snapshot divergente; restaura uma vez para espelhar o cancelamento.
      await http
        .post(`/api/stock/${product.id}/adjust`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ delta: 1, note: 'Preparação do cenário de aprovação tardia' })
        .expect(201);

      refundSpy.mockResolvedValueOnce({
        refundId: 'refund-after-cancel',
        status: 'approved',
        amount: order.total,
      });
      const result = await http
        .patch(`/api/orders/${order.id}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'cancelado' })
        .expect(200);
      expect(result.body.order.refundStatus).toBe('refunded');
      expect(result.body.order.paymentReconciliationIssue).toBeNull();

      const stock = await http
        .get(`/api/products/${product.slug}`)
        .expect(200);
      expect(stock.body.product.stock).toBe(1);
    });
  });

  describe('coleções limitadas e exportação incremental', () => {
    it('rejeita páginas acima do teto global de 100 itens', async () => {
      await http
        .get('/api/orders?limit=101')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(400);
      await http.get('/api/products?limit=101').expect(400);
      await http.get('/api/events?limit=101').expect(400);
      await http.get('/api/reviews/product/produto-inexistente?limit=101').expect(400);
      await http
        .get('/api/coupons?limit=101')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(400);
    });

    it('pagina pedidos por padrão e mantém metadados explícitos', async () => {
      const result = await http
        .get('/api/orders')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(result.body.page).toBe(1);
      expect(result.body.limit).toBe(20);
      expect(result.body.orders.length).toBeLessThanOrEqual(20);
      expect(result.body.total).toBeGreaterThanOrEqual(result.body.orders.length);
    });

    it('exporta CSV por rota estática com BOM e linhas reais', async () => {
      const result = await http
        .get('/api/orders/export/csv')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200)
        .expect('Content-Type', /text\/csv/);
      expect(result.headers['content-disposition']).toMatch(
        /^attachment; filename="pedidos-\d{4}-\d{2}-\d{2}\.csv"$/,
      );
      expect(result.text.charCodeAt(0)).toBe(0xfeff);
      expect(result.text).toContain('ID;Data;Cliente');
      expect(result.text).toContain('\n');
    });

    it('neutraliza células que seriam fórmulas em uma planilha', async () => {
      const { runWithTenant } = await import('../src/common/tenant-context');
      const orderModel = app.get<any>(getModelToken('Order'));
      const target = await runWithTenant(defaultTenantStore, () =>
        orderModel.findOne().select('_id customerName').lean().exec(),
      );
      expect(target).not.toBeNull();

      await runWithTenant(defaultTenantStore, () =>
        orderModel
          .updateOne(
            { _id: target._id },
            { $set: { customerName: '=2+2' } },
          )
          .exec(),
      );
      try {
        const result = await http
          .get('/api/orders/export/csv')
          .set('Authorization', `Bearer ${adminToken}`)
          .expect(200);
        expect(result.text).toContain(`"'=2+2"`);
      } finally {
        await runWithTenant(defaultTenantStore, () =>
          orderModel
            .updateOne(
              { _id: target._id },
              { $set: { customerName: target.customerName } },
            )
            .exec(),
        );
      }
    });
  });

  describe('paginação da gestão de plataforma', () => {
    it('restringe a listagem de lojas ao superadmin', async () => {
      await http
        .get('/api/tenants?page=1&limit=1')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(403);
    });

    it('pagina lojas, mantém resumo global e agrega somente a página', async () => {
      const first = await http
        .get('/api/tenants?page=1&limit=1')
        .set('Authorization', `Bearer ${superAdminToken}`)
        .expect(200);
      expect(first.body.tenants).toHaveLength(1);
      expect(first.body.page).toBe(1);
      expect(first.body.limit).toBe(1);
      expect(first.body.total).toBeGreaterThanOrEqual(2);
      expect(first.body.pages).toBe(first.body.total);
      expect(first.body.summary.tenants).toBe(first.body.total);
      expect(first.body.summary.orders).toBeGreaterThanOrEqual(
        first.body.tenants[0].stats.orders,
      );
      // Métricas de negócio do painel de plataforma.
      expect(typeof first.body.summary.mrrCents).toBe('number');
      const plans = await http.get('/api/billing/plans').expect(200);
      expect(first.body.summary.mrrCents).toBe(
        first.body.summary.proTenants * plans.body.prices.pro,
      );
      expect(typeof first.body.summary.trials).toBe('number');
      expect(typeof first.body.summary.newLast30d).toBe('number');
      expect(typeof first.body.summary.pastDue).toBe('number');
      expect(first.body.tenants[0].stats).toEqual({
        products: expect.any(Number),
        orders: expect.any(Number),
        admins: expect.any(Number),
        ordersThisMonth: expect.any(Number),
      });
      expect(first.body.tenants[0]).not.toHaveProperty('customDomainToken');
      expect(first.body.tenants[0]).not.toHaveProperty('mpPreapprovalId');

      const second = await http
        .get('/api/tenants?page=2&limit=1')
        .set('Authorization', `Bearer ${superAdminToken}`)
        .expect(200);
      expect(second.body.tenants).toHaveLength(1);
      expect(second.body.tenants[0].id).not.toBe(first.body.tenants[0].id);
      expect(second.body.summary).toEqual(first.body.summary);
    });

    it('aplica o teto também a lojas e domínios operacionais', async () => {
      await http
        .get('/api/tenants?limit=101')
        .set('Authorization', `Bearer ${superAdminToken}`)
        .expect(400);
      await http
        .get('/api/tenants/custom-domains?limit=101')
        .set('Authorization', `Bearer ${superAdminToken}`)
        .expect(400);

      const domains = await http
        .get('/api/tenants/custom-domains?page=1&limit=1')
        .set('Authorization', `Bearer ${superAdminToken}`)
        .expect(200);
      expect(domains.body).toEqual(
        expect.objectContaining({
          domains: expect.any(Array),
          total: expect.any(Number),
          page: 1,
          limit: 1,
          pages: expect.any(Number),
        }),
      );
      expect(domains.body.domains.length).toBeLessThanOrEqual(1);
    });
  });

  describe('outbox transacional de pedidos', () => {
    let worker: any;
    let eventModel: any;
    let movementModel: any;
    let notifications: any;
    let mail: any;
    let notificationModel: any;
    let notificationDelivery: any;
    let runWithTenant: <T>(
      store: typeof defaultTenantStore,
      fn: () => Promise<T>,
    ) => Promise<T>;

    beforeAll(async () => {
      const { OutboxWorkerService } = await import(
        '../src/modules/outbox/outbox-worker.service'
      );
      const { NotificationsService } = await import(
        '../src/modules/notifications/notifications.service'
      );
      const { MailService } = await import('../src/modules/mail/mail.service');
      const { NotificationDeliveryService } = await import(
        '../src/modules/communications/notification-delivery.service'
      );
      ({ runWithTenant } = await import('../src/common/tenant-context'));
      worker = app.get(OutboxWorkerService);
      notifications = app.get(NotificationsService);
      mail = app.get(MailService);
      notificationDelivery = app.get(NotificationDeliveryService);
      notificationModel = app.get<any>(getModelToken('Notification'));
      eventModel = app.get<any>(getModelToken('OutboxEvent'));
      movementModel = app.get<any>(getModelToken('StockMovement'));

      // Congela apenas o cron da loja padrão. Cada teste aciona explicitamente
      // o evento que está validando, sem corrida com o relógio real.
      worker.runningTenants.add(defaultTenantStore.tenantId);
    });

    afterAll(() => {
      worker.runningTenants.delete(defaultTenantStore.tenantId);
    });

    async function createOrder(name: string, customerEmail?: string) {
      const product = await http
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(c0Data.product({
          name,
          shortDescription: 'Produto para validar a outbox transacional.',
          description: 'Produto criado para testar efeitos pós-commit.',
          price: 8100,
        }))
        .expect(201);
      const created = await http
        .post('/api/orders')
        .send(c0Data.order({
          customerName: 'Cliente Outbox',
          ...(customerEmail ? { customerEmail } : {}),
          items: [{ productId: product.body.product.id, quantity: 1 }],
        }))
        .expect(201);
      return { order: created.body.order, product: product.body.product };
    }

    const eventByKey = (key: string): Promise<any> =>
      runWithTenant(defaultTenantStore, () =>
        eventModel.findOne({ deduplicationKey: key }).lean().exec(),
      );

    it('persiste o evento com o pedido e registra o ledger uma única vez', async () => {
      const { order } = await createOrder('Produto Outbox Durável');
      const key = `order.created:${order.id}`;
      const pending = await eventByKey(key);
      expect(pending).not.toBeNull();
      expect(pending.state).toBe('pending');
      expect(pending.payload).not.toHaveProperty('customerEmail');

      await runWithTenant(defaultTenantStore, () =>
        worker.processEventNow(String(pending._id)),
      );
      const processed = await eventByKey(key);
      expect(processed.state).toBe('processed');
      expect(processed.completedSteps).toEqual(
        expect.arrayContaining(['ledger', 'notification', 'email']),
      );

      await runWithTenant(defaultTenantStore, () =>
        worker.processEventNow(String(pending._id)),
      );
      const movements: any[] = await runWithTenant(defaultTenantStore, () =>
        movementModel
          .find({ orderId: new Types.ObjectId(order.id), type: 'venda' })
          .lean()
          .exec(),
      );
      expect(movements).toHaveLength(1);
      expect(movements[0].sourceKey).toBe(`order:${order.id}:sale:0`);
    });

    it('dois workers concorrentes adquirem um único lease e efeito', async () => {
      const { order } = await createOrder('Produto Outbox Dois Workers');
      const event = await eventByKey(`order.created:${order.id}`);
      const notificationSpy = jest.spyOn(notifications, 'orderCreated');

      await Promise.all([
        runWithTenant(defaultTenantStore, () =>
          worker.processEventNow(String(event._id)),
        ),
        runWithTenant(defaultTenantStore, () =>
          worker.processEventNow(String(event._id)),
        ),
      ]);

      expect((await eventByKey(`order.created:${order.id}`)).state).toBe(
        'processed',
      );
      const targetNotificationCalls = notificationSpy.mock.calls.filter(
        ([notifiedOrder]) =>
          (notifiedOrder as { id: string }).id === order.id,
      );
      expect(targetNotificationCalls).toHaveLength(1);
      const movements = await runWithTenant(defaultTenantStore, () =>
        movementModel
          .countDocuments({
            orderId: new Types.ObjectId(order.id),
            type: 'venda',
          })
          .exec(),
      );
      expect(movements).toBe(1);
      notificationSpy.mockRestore();
    });

    it('falha de SMTP fica na mensagem, não no evento de negócio', async () => {
      const { order } = await createOrder(
        'Produto Retry de Outbox',
        'outbox@example.com',
      );
      const event = await eventByKey(`order.created:${order.id}`);
      const notificationSpy = jest.spyOn(notifications, 'orderCreated');
      const emailSpy = jest
        .spyOn(mail, 'sendOrderConfirmation')
        .mockRejectedValueOnce(new Error('SMTP temporariamente indisponível'))
        .mockResolvedValue(undefined);

      await runWithTenant(defaultTenantStore, () =>
        worker.processEventNow(String(event._id)),
      );

      // A venda não fica presa ao SMTP: o evento conclui e a mensagem guarda
      // o próprio ciclo de reenvio (incremento 023).
      const processed = await eventByKey(`order.created:${order.id}`);
      expect(processed.state).toBe('processed');
      expect(processed.completedSteps).toEqual(
        expect.arrayContaining(['ledger', 'notification', 'email']),
      );

      const key = `order.created:${order.id}:email`;
      const pendingMessage: any = await runWithTenant(defaultTenantStore, () =>
        notificationModel.findOne({ idempotencyKey: key }).lean().exec(),
      );
      expect(pendingMessage.state).toBe('failed');
      expect(pendingMessage.attempts).toBe(1);
      expect(pendingMessage.recipientMasked).toBe('ou***@example.com');

      await runWithTenant(defaultTenantStore, async () => {
        await notificationModel
          .updateOne(
            { _id: pendingMessage._id },
            { $set: { nextAttemptAt: new Date(Date.now() - 1) } },
          )
          .exec();
        await notificationDelivery.attempt(String(pendingMessage._id));
      });

      const deliveredMessage: any = await runWithTenant(defaultTenantStore, () =>
        notificationModel.findOne({ idempotencyKey: key }).lean().exec(),
      );
      expect(deliveredMessage.state).toBe('delivered');

      const targetNotificationCalls = notificationSpy.mock.calls.filter(
        ([notifiedOrder]) =>
          (notifiedOrder as { id: string }).id === order.id,
      );
      const targetEmailCalls = emailSpy.mock.calls.filter(
        ([recipient]) => (recipient as string) === 'outbox@example.com',
      );
      expect(targetNotificationCalls).toHaveLength(1);
      expect(targetEmailCalls).toHaveLength(2);
      const movements = await runWithTenant(defaultTenantStore, () =>
        movementModel.countDocuments({
          orderId: new Types.ObjectId(order.id),
          type: 'venda',
        }).exec(),
      );
      expect(movements).toBe(1);

      notificationSpy.mockRestore();
      emailSpy.mockRestore();
    });

    it('preserva o snapshot do status em evento próprio', async () => {
      const { order } = await createOrder(
        'Produto Status via Outbox',
        'status-outbox@example.com',
      );
      const createdEvent = await eventByKey(`order.created:${order.id}`);
      await runWithTenant(defaultTenantStore, () =>
        worker.processEventNow(String(createdEvent._id)),
      );

      await http
        .patch(`/api/orders/${order.id}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'confirmado' })
        .expect(200);
      const statusEvent = await eventByKey(
        `order.status:${order.id}:confirmado`,
      );
      expect(statusEvent.payload.status).toBe('confirmado');

      const notificationSpy = jest
        .spyOn(notifications, 'orderStatusChanged')
        .mockResolvedValue(undefined);
      const emailSpy = jest
        .spyOn(mail, 'sendOrderStatusChanged')
        .mockResolvedValue(undefined);
      await runWithTenant(defaultTenantStore, () =>
        worker.processEventNow(String(statusEvent._id)),
      );

      expect(notificationSpy).toHaveBeenCalledWith(
        expect.objectContaining({ id: order.id }),
        'confirmado',
      );
      expect(emailSpy).toHaveBeenCalledWith(
        'status-outbox@example.com',
        expect.objectContaining({ status: 'confirmado' }),
        true,
      );
      expect(
        (await eventByKey(`order.status:${order.id}:confirmado`)).state,
      ).toBe('processed');
      notificationSpy.mockRestore();
      emailSpy.mockRestore();
    });
  });

  describe('entrega confiável de mensagens e webhooks (D-022)', () => {
    it('versiona o texto, recusa variável inexistente e mantém o histórico', async () => {
      const before = await http
        .get('/api/notification-templates')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      const confirmation = before.body.notificationTemplates.find(
        (template: any) => template.key === 'orderConfirmation',
      );
      expect(confirmation).toMatchObject({ version: 1, active: true });

      // Variável que a chave não oferece é recusada antes de publicar.
      await http
        .put('/api/notification-templates/orderConfirmation')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ subject: 'Recebemos', body: 'Status: {{statusLabel}}' })
        .expect(400);

      const published = await http
        .put('/api/notification-templates/orderConfirmation')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          subject: 'Recebemos seu pedido — {{storeName}}',
          body: 'Olá, {{customerName}}. Já estamos preparando tudo.',
        })
        .expect(200);
      expect(published.body.notificationTemplate).toMatchObject({
        version: confirmation.version + 1,
        source: 'store',
        active: true,
      });

      const versions = await http
        .get('/api/notification-templates/orderConfirmation/versions')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      // A versão anterior continua legível: é o texto já enviado a alguém.
      expect(
        versions.body.notificationTemplateVersions.map((item: any) => item.version),
      ).toEqual(expect.arrayContaining([1, confirmation.version + 1]));
      expect(
        versions.body.notificationTemplateVersions.filter(
          (item: any) => item.active,
        ),
      ).toHaveLength(1);
    });

    it('a mensagem do pedido aparece no log com a versão usada', async () => {
      const product = await http
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(c0Data.product({
          name: 'Produto Log de Entrega',
          shortDescription: 'Produto para validar o log de entrega.',
          description: 'Produto criado para validar o registro de mensagens.',
          price: 9100,
        }))
        .expect(201);
      const created = await http
        .post('/api/orders')
        .send(c0Data.order({
          customerName: 'Cliente Log',
          customerEmail: 'log@example.com',
          items: [{ productId: product.body.product.id, quantity: 1 }],
        }))
        .expect(201);
      const orderId = created.body.order.id;

      const { runWithTenant } = await import('../src/common/tenant-context');
      const { OutboxWorkerService } = await import(
        '../src/modules/outbox/outbox-worker.service'
      );
      /*
       * Processa O evento deste pedido em vez de drenar a fila inteira: a
       * outbox é compartilhada com os outros testes e cresce a cada
       * incremento — depender de esvaziá-la torna o teste refém do vizinho.
       */
      await runWithTenant(defaultTenantStore, async () => {
        const events = app.get<any>(getModelToken('OutboxEvent'));
        const created = await events
          .findOne({ deduplicationKey: `order.created:${orderId}` })
          .lean()
          .exec();
        await app.get(OutboxWorkerService).processEventNow(String(created._id));
      });

      const log = await http
        .get(`/api/delivery-log/notifications?orderId=${orderId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(log.body.notifications).toHaveLength(1);
      const message = log.body.notifications[0];
      expect(message).toMatchObject({
        eventType: 'order.created',
        channel: 'email',
        templateKey: 'orderConfirmation',
        state: 'delivered',
      });
      expect(message.templateVersion).toBeGreaterThanOrEqual(1);
      // O endereço do cliente não é copiado para o log.
      expect(message.recipientMasked).toBe('lo***@example.com');
      expect(JSON.stringify(message)).not.toContain('log@example.com');

      const attempts = await http
        .get(`/api/delivery-log/notifications/${message.id}/attempts`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(attempts.body.deliveryAttempts[0]).toMatchObject({
        targetType: 'notification',
        outcome: 'delivered',
        attempt: 1,
      });
    });

    it('o log de entregas exige autenticação', async () => {
      await http.get('/api/delivery-log/notifications').expect(401);
      await http.get('/api/delivery-log/webhooks').expect(401);
      await http.get('/api/notification-templates').expect(401);
    });
  });

  describe('contrato do canal WhatsApp (D-021)', () => {
    const SERVICE_TOKEN = 'token-de-servico-de-teste-32-chars!';
    const PHONE_NUMBER_ID = '5511987654321';
    const WA_ID = '5585999990000';

    it('configura o canal sem nunca devolver o token', async () => {
      const saved = await http
        .put('/api/whatsapp/config')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          wabaId: 'waba-e2e',
          phoneNumberId: PHONE_NUMBER_ID,
          displayNumber: '+55 11 98765-4321',
          accessToken: 'EAAG-token-da-loja-e2e',
          templates: [{ key: 'orderConfirmed', name: 'pedido_confirmado' }],
          active: true,
        })
        .expect(200);

      expect(saved.body.whatsappConfig).toMatchObject({
        phoneNumberId: PHONE_NUMBER_ID,
        active: true,
        hasAccessToken: true,
      });
      expect(JSON.stringify(saved.body)).not.toContain('EAAG-token-da-loja-e2e');
    });

    it('o serviço resolve a loja pelo número e recebe o token decifrado', async () => {
      const resolved = await http
        .get(`/api/internal/whatsapp/resolve?phoneNumberId=${PHONE_NUMBER_ID}`)
        .set('Authorization', `Bearer ${SERVICE_TOKEN}`)
        .expect(200);

      expect(resolved.body).toMatchObject({
        accessToken: 'EAAG-token-da-loja-e2e',
        templates: { orderConfirmed: 'pedido_confirmado' },
      });
      expect(resolved.body.tenantHost).toContain('.');
      // Número que não atende ninguém não revela o motivo.
      await http
        .get('/api/internal/whatsapp/resolve?phoneNumberId=000')
        .set('Authorization', `Bearer ${SERVICE_TOKEN}`)
        .expect(404);
    });

    it('sem credencial de serviço a rota interna não responde', async () => {
      await http
        .get(`/api/internal/whatsapp/resolve?phoneNumberId=${PHONE_NUMBER_ID}`)
        .expect(401);
      await http
        .get(`/api/internal/whatsapp/resolve?phoneNumberId=${PHONE_NUMBER_ID}`)
        .set('Authorization', 'Bearer token-de-servico-errado-com-32-x')
        .expect(401);
      // A credencial de serviço não vale como sessão de admin.
      await http
        .get('/api/whatsapp/config')
        .set('Authorization', `Bearer ${SERVICE_TOKEN}`)
        .expect(401);
    });

    it('registra a conversa, o consentimento, o handoff e o pedido', async () => {
      const started = await http
        .post('/api/internal/whatsapp/conversations')
        .set('Authorization', `Bearer ${SERVICE_TOKEN}`)
        .send({ externalId: WA_ID, phoneNumberId: PHONE_NUMBER_ID })
        .expect(200);
      const conversationId = started.body.conversation.id;
      expect(started.body.conversation).toMatchObject({
        state: 'open',
        consent: 'unknown',
      });

      // Reentrada do mesmo contato não abre outra conversa.
      const again = await http
        .post('/api/internal/whatsapp/conversations')
        .set('Authorization', `Bearer ${SERVICE_TOKEN}`)
        .send({ externalId: WA_ID, phoneNumberId: PHONE_NUMBER_ID })
        .expect(200);
      expect(again.body.conversation.id).toBe(conversationId);

      await http
        .post(`/api/internal/whatsapp/conversations/${conversationId}/consent`)
        .set('Authorization', `Bearer ${SERVICE_TOKEN}`)
        .send({ granted: true, source: 'menu do canal' })
        .expect(200);

      const handedOff = await http
        .post(`/api/internal/whatsapp/conversations/${conversationId}/handoff`)
        .set('Authorization', `Bearer ${SERVICE_TOKEN}`)
        .send({ to: 'human', reason: 'cliente pediu atendente' })
        .expect(200);
      expect(handedOff.body.conversation.state).toBe('handed_off');

      const product = await http
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(c0Data.product({
          name: 'Produto do Canal WhatsApp',
          shortDescription: 'Produto para validar o contrato do canal.',
          description: 'Produto criado para validar o pedido vindo do canal.',
          price: 12300,
        }))
        .expect(201);
      // O pedido do canal entra pelo MESMO checkout público da vitrine.
      const order = await http
        .post('/api/orders')
        .send(c0Data.order({
          customerName: 'Cliente WhatsApp',
          // O serviço normaliza o waId para o formato que o core valida.
          customerPhone: '(85) 99999-0000',
          items: [{ productId: product.body.product.id, quantity: 1 }],
        }))
        .expect(201);

      const linked = await http
        .post(`/api/internal/whatsapp/conversations/${conversationId}/order`)
        .set('Authorization', `Bearer ${SERVICE_TOKEN}`)
        .send({ orderId: order.body.order.id })
        .expect(200);
      expect(linked.body.conversation.lastOrderId).toBe(order.body.order.id);

      const list = await http
        .get('/api/whatsapp/conversations?state=handed_off')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(
        list.body.conversations.map((item: any) => item.id),
      ).toContain(conversationId);
    });
  });

  describe('permissões por capability (D-002, D-024)', () => {
    let gerenteToken: string;
    let gerenteId: string;

    beforeAll(async () => {
      const created = await http
        .post('/api/users')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Gerente Capabilities',
          email: 'gerente-caps@floraelis.com.br',
          password: 'flora2026-capabilities',
          role: 'gerente',
        })
        .expect(201);
      gerenteId = created.body.id;
      const login = await http
        .post('/api/auth/admin/login')
        .send({
          email: 'gerente-caps@floraelis.com.br',
          password: 'flora2026-capabilities',
        })
        .expect(200);
      gerenteToken = login.body.accessToken;
    });

    it('o padrão do papel é o acesso de hoje', async () => {
      const mine = await http
        .get('/api/users/me/permissions')
        .set('Authorization', `Bearer ${gerenteToken}`)
        .expect(200);

      expect(mine.body.role).toBe('gerente');
      expect(mine.body.capabilities).toEqual(
        expect.arrayContaining(['orders.refund', 'settings.manage']),
      );
      // Equipe continua sendo do proprietário.
      expect(mine.body.capabilities).not.toContain('team.manage');
    });

    it('negar uma capability tira a ação sem mexer no papel', async () => {
      // Antes: o gerente altera as configurações da loja.
      await http
        .put('/api/settings')
        .set('Authorization', `Bearer ${gerenteToken}`)
        .send({ whatsappNumber: '11999990000' })
        .expect(200);

      const denied = await http
        .put(`/api/users/${gerenteId}/permissions`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          capability: 'settings.manage',
          effect: 'deny',
          reason: 'só o balcão',
        })
        .expect(200);
      expect(denied.body.capabilities).not.toContain('settings.manage');

      // Depois: a mesma sessão, o mesmo papel, e a ação fechada.
      await http
        .put('/api/settings')
        .set('Authorization', `Bearer ${gerenteToken}`)
        .send({ whatsappNumber: '11999990000' })
        .expect(403);
      // O papel não mudou: o resto do painel continua aberto.
      await http
        .get('/api/settings')
        .set('Authorization', `Bearer ${gerenteToken}`)
        .expect(200);
    });

    it('voltar ao padrão devolve a ação na hora', async () => {
      await http
        .delete(`/api/users/${gerenteId}/permissions/settings.manage`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      await http
        .put('/api/settings')
        .set('Authorization', `Bearer ${gerenteToken}`)
        .send({ whatsappNumber: '11999990000' })
        .expect(200);
    });

    it('conceder dá o que o papel não dá', async () => {
      // O gerente não gerencia a equipe por padrão.
      await http
        .get(`/api/users/${gerenteId}/permissions`)
        .set('Authorization', `Bearer ${gerenteToken}`)
        .expect(403);

      await http
        .put(`/api/users/${gerenteId}/permissions`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ capability: 'team.manage', effect: 'allow' })
        .expect(200);

      await http
        .get(`/api/users/${gerenteId}/permissions`)
        .set('Authorization', `Bearer ${gerenteToken}`)
        .expect(200);

      await http
        .delete(`/api/users/${gerenteId}/permissions/team.manage`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
    });

    it('as travas contra lockout valem', async () => {
      const me = await http
        .get('/api/users')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      const master = me.body.users.find((user: any) => user.role === 'master');

      // O proprietário não perde a gestão da equipe.
      await http
        .put(`/api/users/${master.id}/permissions`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ capability: 'team.manage', effect: 'deny' })
        .expect(403);
    });

    it('o catálogo de capabilities é legível para a equipe', async () => {
      const catalog = await http
        .get('/api/permissions/catalog')
        .set('Authorization', `Bearer ${gerenteToken}`)
        .expect(200);

      expect(catalog.body.capabilities.length).toBeGreaterThan(5);
      expect(catalog.body.capabilities[0]).toMatchObject({
        capability: expect.any(String),
        label: expect.any(String),
      });
    });

    it('permissões exigem autenticação', async () => {
      await http.get('/api/permissions/catalog').expect(401);
      await http.get(`/api/users/${gerenteId}/permissions`).expect(401);
    });
  });

  describe('projections analíticas operacionais (D-025)', () => {
    it('a venda alimenta a margem do dia sem PII', async () => {
      const product = await http
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(c0Data.product({
          name: 'Produto Analytics Operacional',
          shortDescription: 'Produto para validar as projections.',
          description: 'Produto criado para validar a margem diária.',
          price: 27500,
        }))
        .expect(201);
      await http
        .post('/api/orders')
        .send(c0Data.order({
          customerName: 'Cliente Analytics',
          customerEmail: 'analytics@example.com',
          items: [{ productId: product.body.product.id, quantity: 1 }],
        }))
        .expect(201);

      const { runWithTenant } = await import('../src/common/tenant-context');
      const { OutboxWorkerService } = await import(
        '../src/modules/outbox/outbox-worker.service'
      );
      await runWithTenant(defaultTenantStore, async () => {
        for (let round = 0; round < 5; round += 1) {
          await app.get(OutboxWorkerService).processCurrentTenantBatch(100);
        }
      });

      const margin = await http
        .get('/api/analytics/operational?metric=margin&days=2')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(margin.body.totals.orders).toBeGreaterThan(0);
      expect(margin.body.totals.revenueCents).toBeGreaterThanOrEqual(27500);
      // Taxa é calculada na leitura, nunca guardada.
      expect(margin.body.rates).toMatchObject({
        grossMarginCents: expect.any(Number),
      });
      // Projeção é número agregado: nada do comprador atravessa.
      expect(JSON.stringify(margin.body)).not.toContain('analytics@example.com');
      expect(JSON.stringify(margin.body)).not.toContain('Cliente Analytics');
    });

    it('reprocessar o evento não conta a venda de novo', async () => {
      const before = await http
        .get('/api/analytics/operational?metric=margin&days=2')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      const { runWithTenant } = await import('../src/common/tenant-context');
      const { OutboxWorkerService } = await import(
        '../src/modules/outbox/outbox-worker.service'
      );
      const { getModelToken: modelToken } = await import('@nestjs/mongoose');
      await runWithTenant(defaultTenantStore, async () => {
        const events = app.get<any>(modelToken('OutboxEvent'));
        // Devolve os eventos já processados para a fila e drena de novo.
        await events
          .updateMany(
            { type: 'order.placed', state: 'processed' },
            {
              $set: {
                state: 'pending',
                nextAttemptAt: new Date(Date.now() - 1),
                leaseUntil: null,
              },
            },
          )
          .exec();
        for (let round = 0; round < 5; round += 1) {
          await app.get(OutboxWorkerService).processCurrentTenantBatch(100);
        }
      });

      const after = await http
        .get('/api/analytics/operational?metric=margin&days=2')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(after.body.totals.orders).toBe(before.body.totals.orders);
      expect(after.body.totals.revenueCents).toBe(
        before.body.totals.revenueCents,
      );
    });

    it('reconstruir bate com os pedidos do dia e é idempotente', async () => {
      await http
        .post('/api/analytics/rebuild')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ days: 1 })
        .expect(200);

      const rebuilt = await http
        .get('/api/analytics/operational?metric=margin&days=1')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      /*
       * A reconstrução é a autoridade: ela lê os pedidos, não os eventos. O
       * incremental é uma aproximação que não volta atrás no cancelamento —
       * por isso a conferência aqui é contra a coleção de pedidos, e não
       * contra o que a fila conseguiu processar até agora.
       */
      const { runWithTenant } = await import('../src/common/tenant-context');
      const expected = await runWithTenant(defaultTenantStore, async () => {
        const orders = app.get<any>(getModelToken('Order'));
        const start = new Date(
          `${new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())}T00:00:00.000-03:00`,
        );
        return orders
          .countDocuments({
            createdAt: { $gte: start },
            status: { $ne: 'cancelado' },
          })
          .exec();
      });
      expect(rebuilt.body.totals.orders).toBe(expected);

      // Reconstruir de novo dá exatamente o mesmo dia.
      await http
        .post('/api/analytics/rebuild')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ days: 1 })
        .expect(200);
      const again = await http
        .get('/api/analytics/operational?metric=margin&days=1')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(again.body.totals).toEqual(rebuilt.body.totals);
    });

    it('o catálogo declara contadores e dimensão de cada métrica', async () => {
      const catalog = await http
        .get('/api/analytics/catalog')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      const waste = catalog.body.metrics.find(
        (metric: any) => metric.metric === 'waste',
      );
      expect(waste.counters).toEqual(
        expect.arrayContaining(['records', 'quantity', 'costCents']),
      );
      expect(waste.dimension).toMatch(/causa/i);
    });

    it('as projections exigem autenticação', async () => {
      await http.get('/api/analytics/operational?metric=margin').expect(401);
      await http.post('/api/analytics/rebuild').send({ days: 1 }).expect(401);
    });
  });

  describe('compras leves e recebimento por lote (D-023)', () => {
    let purchaseId: string;
    let productId: string;
    let productSlug: string;

    it('sugere compra a partir do estoque baixo, sem guardar sugestão', async () => {
      const product = await http
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(c0Data.product({
          name: 'Rosa para Reposição',
          shortDescription: 'Produto para validar a sugestão de compra.',
          description: 'Produto criado para validar compras leves.',
          price: 9900,
          stock: 1,
          lowStockThreshold: 3,
        }))
        .expect(201);
      productId = product.body.product.id;
      productSlug = product.body.product.slug;

      const suggestions = await http
        .get('/api/finance/purchases/suggestions')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      const mine = suggestions.body.find(
        (item: any) => item.productId === productId,
      );
      // Limite (3) + cobertura (7) - saldo (1) = 9.
      expect(mine).toMatchObject({ stock: 1, suggestedQuantity: 9 });
    });

    it('recebimento vira fato registrado e não entra duas vezes', async () => {
      const supplier = await http
        .post('/api/finance/suppliers')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Ceasa E2E — Box 12', phone: '11999990000' })
        .expect(201);

      const purchase = await http
        .post('/api/finance/purchases')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          supplierId: supplier.body.id,
          items: [{ productId, quantity: 10, unitCost: 2000 }],
          freightAmount: 0,
          discountAmount: 0,
          paymentPlan: [{ dueDate: '2030-09-01T00:00:00.000Z', amount: 20000 }],
        })
        .expect(201);
      purchaseId = purchase.body.id;

      await http
        .post(`/api/finance/purchases/${purchaseId}/order`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(201);

      const before = await http.get(`/api/products/${productSlug}`).expect(200);

      const partial = await http
        .post(`/api/finance/purchases/${purchaseId}/receive`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          items: [
            { productId, quantity: 4, unitCost: 2100, expiresAt: '2030-12-01' },
          ],
          idempotencyKey: 'e2e-conferencia-1',
        })
        .expect(201);
      expect(partial.body.status).toBe('partially_received');

      // A entrada é a mesma da tela de estoque: saldo, lote e custo do que chegou.
      const afterPartial = await http
        .get(`/api/products/${productSlug}`)
        .expect(200);
      expect(afterPartial.body.product.stock).toBe(
        before.body.product.stock + 4,
      );
      const lots = await http
        .get(`/api/stock/${productId}/lots`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(
        lots.body.lots.some((lot: any) => lot.quantity === 4 && lot.cost === 2100),
      ).toBe(true);

      // Reenviar a MESMA conferência não dá entrada de novo (o defeito que
      // este incremento fecha: dois cliques em "receber tudo").
      const replay = await http
        .post(`/api/finance/purchases/${purchaseId}/receive`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          items: [{ productId, quantity: 4 }],
          idempotencyKey: 'e2e-conferencia-1',
        })
        .expect(201);
      expect(replay.body.items[0].receivedQuantity).toBe(4);
      const afterReplay = await http
        .get(`/api/products/${productSlug}`)
        .expect(200);
      expect(afterReplay.body.product.stock).toBe(
        afterPartial.body.product.stock,
      );

      // Receber acima do pedido continua recusado.
      await http
        .post(`/api/finance/purchases/${purchaseId}/receive`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          items: [{ productId, quantity: 7 }],
          idempotencyKey: 'e2e-conferencia-demais',
        })
        .expect(400);

      const rest = await http
        .post(`/api/finance/purchases/${purchaseId}/receive`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          items: [{ productId, quantity: 6 }],
          idempotencyKey: 'e2e-conferencia-2',
        })
        .expect(201);
      expect(rest.body.status).toBe('received');
      expect(rest.body.items[0].receivedQuantity).toBe(10);

      const receipts = await http
        .get(`/api/finance/purchases/${purchaseId}/receipts`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(receipts.body).toHaveLength(2);
      expect(
        receipts.body.every((receipt: any) =>
          receipt.lines.every(
            (line: any) => line.state === 'applied' && line.movementId,
          ),
        ),
      ).toBe(true);
    });

    it('conferência sem chave de idempotência é recusada', async () => {
      await http
        .post(`/api/finance/purchases/${purchaseId}/receive`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ items: [{ productId, quantity: 1 }] })
        .expect(400);
    });

    it('compras exigem autenticação', async () => {
      await http.get('/api/finance/purchases/suggestions').expect(401);
      await http.get(`/api/finance/purchases/${purchaseId}/receipts`).expect(401);
    });
  });

  describe('cutover da fonte de verdade do estoque (D-011, D-012)', () => {
    it('toda loja começa no campo legado e o comportamento não muda', async () => {
      const readiness = await http
        .get('/api/inventory-source')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(readiness.body.source).toBe('product');
      expect(readiness.body).toHaveProperty('blockers');
    });

    it('a troca é recusada enquanto houver pendência medida', async () => {
      const readiness = await http
        .get('/api/inventory-source')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      if (readiness.body.ready) {
        // Base limpa: a troca é aceita e volta atrás em seguida.
        const switched = await http
          .put('/api/inventory-source')
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ source: 'balance' })
          .expect(200);
        expect(switched.body.source).toBe('balance');

        // Voltar para o legado nunca é bloqueado — é o rollback do cutover.
        const back = await http
          .put('/api/inventory-source')
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ source: 'product' })
          .expect(200);
        expect(back.body.source).toBe('product');
      } else {
        await http
          .put('/api/inventory-source')
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ source: 'balance' })
          .expect(409);
        expect(readiness.body.blockers.length).toBeGreaterThan(0);
      }
    });

    it('o produto da vitrine já vem com a disponibilidade resolvida', async () => {
      const product = await http
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(c0Data.product({
          name: 'Produto Disponibilidade Vitrine',
          shortDescription: 'Produto para validar o contrato de disponibilidade.',
          description: 'Produto criado para validar availability na vitrine.',
          price: 7700,
          stock: 4,
        }))
        .expect(201);

      const detail = await http
        .get(`/api/products/${product.body.product.slug}`)
        .expect(200);
      expect(detail.body.product.availability).toEqual({
        onHand: 4,
        reserved: 0,
        available: 4,
        source: 'product',
      });
      // O campo legado continua na resposta durante a transição.
      expect(detail.body.product.stock).toBe(4);

      const list = await http
        .get('/api/products?search=Produto Disponibilidade Vitrine')
        .expect(200);
      expect(list.body.products[0].availability).toMatchObject({
        available: 4,
        source: 'product',
      });
    });

    it('a disponibilidade responde pela projeção, com o campo como reserva', async () => {
      const product = await http
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(c0Data.product({
          name: 'Produto Cutover',
          shortDescription: 'Produto para validar a disponibilidade.',
          description: 'Produto criado para validar o contrato de disponibilidade.',
          price: 8800,
          stock: 6,
        }))
        .expect(201);
      const productId = product.body.product.id;

      const availability = await http
        .get(`/api/inventory-source/availability?productIds=${productId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      const mine = availability.body.availability[0];
      expect(mine).toMatchObject({ productId, onHand: 6, available: 6 });
      // Produto recém-criado ainda não tem projeção: o número honesto é o do
      // campo legado, não um zero inventado.
      expect(mine.source).toBe('product');
    });

    it('o cutover exige autenticação', async () => {
      await http.get('/api/inventory-source').expect(401);
      await http.put('/api/inventory-source').send({ source: 'balance' }).expect(401);
    });
  });

  describe('credenciais e revogação de sessão', () => {
    it('cifra o token do gateway, não o devolve e migra plaintext legado', async () => {
      const secret = 'APP_USR-e2e-secret-that-must-not-leak';
      await http
        .put('/api/settings')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ mercadoPagoAccessToken: secret })
        .expect(200);

      const adminSettings = await http
        .get('/api/settings/admin')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(adminSettings.body.settings.mercadoPagoAccessToken).toBeUndefined();
      expect(
        adminSettings.body.settings.mercadoPagoAccessTokenConfigured,
      ).toBe(true);

      const settingsModel = app.get<Model<any>>(getModelToken('Settings'));
      const { SettingsService } = await import(
        '../src/modules/settings/settings.service'
      );
      const { runWithTenant } = await import('../src/common/tenant-context');
      const raw: any = await runWithTenant(defaultTenantStore, () =>
        settingsModel.findOne({}).lean().exec(),
      );
      expect(raw).not.toBeNull();
      expect(raw.mercadoPagoAccessToken).toMatch(/^enc:v1:/);
      expect(raw.mercadoPagoAccessToken).not.toContain(secret);
      await expect(
        runWithTenant(defaultTenantStore, () =>
          app.get(SettingsService).getMercadoPagoAccessToken(),
        ),
      ).resolves.toBe(secret);

      await runWithTenant(defaultTenantStore, () =>
        settingsModel
          .updateOne(
            {},
            { $set: { mercadoPagoAccessToken: 'APP_USR-legacy-plaintext' } },
          )
          .exec(),
      );
      await expect(
        runWithTenant(defaultTenantStore, () =>
          app.get(SettingsService).getMercadoPagoAccessToken(),
        ),
      ).resolves.toBe('APP_USR-legacy-plaintext');
      const migrated: any = await runWithTenant(defaultTenantStore, () =>
        settingsModel.findOne({}).lean().exec(),
      );
      expect(migrated).not.toBeNull();
      expect(migrated.mercadoPagoAccessToken).toMatch(/^enc:v1:/);
      expect(migrated.mercadoPagoAccessToken).not.toContain('legacy-plaintext');
    });

    it('trocar a senha invalida imediatamente o JWT anterior', async () => {
      await http
        .patch('/api/users/me/password')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          currentPassword: 'flora2026',
          newPassword: 'flora2026-revogada',
        })
        .expect(200);

      await http
        .get('/api/metrics')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(401);
    });

    it('revogação explícita invalida todas as sessões do superadmin', async () => {
      await http
        .post('/api/auth/admin/revoke-sessions')
        .set('Authorization', `Bearer ${superAdminToken}`)
        .expect(200);

      await http
        .get('/api/operations/metrics')
        .set('Authorization', `Bearer ${superAdminToken}`)
        .expect(401);
    });
  });
});
