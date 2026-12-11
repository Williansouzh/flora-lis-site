import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { getModelToken } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AppModule } from '../app.module';
import { enterTenant, tenantStoreOf } from '../common/tenant-context';
import { Product, ProductDocument } from '../modules/products/schemas/product.schema';
import { Tenant, TenantDocument } from '../modules/tenants/schemas/tenant.schema';

/**
 * Onboarding assistido da primeira cliente: VerdeFlora buquês. Roda à mão, nunca
 * no deploy:
 *
 *   node dist/database/seed-onboard-verdeflora.js            (só mostra o que faria)
 *   node dist/database/seed-onboard-verdeflora.js --confirm  (aplica)
 *
 * A loja já existe (a cliente criou a conta). O script NÃO cria tenant, login,
 * logo nem tema. Faz duas coisas:
 *  1. Benefício de cliente parceira: plano Completo grátis até BENEFIT_ENDS_AT,
 *     como teste de cortesia (`trialPlan`). A loja não vira assinante e, no
 *     vencimento, volta ao Grátis pelo mesmo caminho do teste comum.
 *  2. Três produtos de EXEMPLO, marcados como tal, para ela ver a loja
 *     funcionando. Se a loja já tiver qualquer produto, esta parte é pulada.
 * Aborta sem tocar em nada se a loja já tiver um plano pago.
 */
const SLUG = 'verdeflora-buques';
const BENEFIT_PLAN = 'complete' as const;
/** 3 meses a partir de 11/12/2026, até o fim do dia (horário de Brasília). */
const BENEFIT_ENDS_AT = new Date('2027-03-11T23:59:59-03:00');
const IMG = '/images/products';

const EXAMPLE_NOTE =
  'Produto de exemplo, cadastrado pela Floruna para você ver como a loja funciona. ' +
  'Edite com as informações reais ou exclua quando cadastrar os seus produtos.';

const products: Partial<Product>[] = [
  { slug: 'exemplo-buque-de-rosas-vermelhas', name: 'Buquê de rosas vermelhas (exemplo)', shortDescription: 'Produto de exemplo: edite ou exclua.', description: EXAMPLE_NOTE, category: 'buques', price: 14900, discountPrice: null, images: [IMG + '/paixao-vermelha.png'], stock: 5, isActive: true, isFeatured: true },
  { slug: 'exemplo-caixa-presente-com-flores', name: 'Caixa presente com flores (exemplo)', shortDescription: 'Produto de exemplo: edite ou exclua.', description: EXAMPLE_NOTE, category: 'presentes', price: 12900, discountPrice: 10900, images: [IMG + '/caixa-encanto.png'], stock: 5, isActive: true, isFeatured: true },
  { slug: 'exemplo-buque-de-noiva', name: 'Buquê de noiva (exemplo)', shortDescription: 'Produto de exemplo: edite ou exclua.', description: EXAMPLE_NOTE, category: 'eventos', price: 29900, discountPrice: null, images: [IMG + '/jardim-de-lis.png'], stock: 2, isActive: true, isFeatured: true },
];

async function run() {
  const logger = new Logger('OnboardVerdeflora');
  const confirm = process.argv.includes('--confirm');
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['log', 'error', 'warn'] });
  try {
    const tenantModel = app.get<Model<TenantDocument>>(getModelToken(Tenant.name));
    const productModel = app.get<Model<ProductDocument>>(getModelToken(Product.name));

    const tenant = await tenantModel.findOne({ slug: SLUG });
    if (!tenant) throw new Error('A loja "' + SLUG + '" não existe: nada feito.');
    if (tenant.plan !== 'free') throw new Error('A loja já assina o plano "' + tenant.plan + '": abortado sem tocar em nada.');
    enterTenant(tenantStoreOf(tenant));
    const existing = await productModel.countDocuments({});

    logger.log('Loja ' + SLUG + ': plano ' + tenant.plan + ', efetivo ' + tenant.effectivePlan + ', teste até ' + (tenant.trialEndsAt?.toISOString() ?? '-') + ', ' + existing + ' produto(s).');
    logger.log('Vai aplicar: teste de cortesia do plano ' + BENEFIT_PLAN + ' até ' + BENEFIT_ENDS_AT.toISOString() + '.');
    logger.log(existing > 0 ? 'Produtos de exemplo: pulados (a loja já tem produtos).' : 'Produtos de exemplo: ' + products.map((p) => p.name).join('; ') + '.');
    if (!confirm) {
      logger.log('Nada feito: passe --confirm para aplicar.');
      return;
    }

    await tenantModel.updateOne({ _id: tenant._id }, { $set: { trialPlan: BENEFIT_PLAN, trialEndsAt: BENEFIT_ENDS_AT } });
    // Um a um, do último para o primeiro: a vitrine ordena por createdAt desc.
    if (existing === 0) for (const product of [...products].reverse()) await productModel.create(product);

    const after = await tenantModel.findById(tenant._id);
    logger.log('Feito. Plano efetivo agora: ' + after?.effectivePlan + ' até ' + after?.trialEndsAt?.toISOString() + '; produtos: ' + (await productModel.countDocuments({})) + '.');
  } catch (err) {
    logger.error('Falha no onboarding da VerdeFlora', err as Error);
    process.exitCode = 1;
  } finally { await app.close(); }
}

void run();
