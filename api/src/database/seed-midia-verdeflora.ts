import { HeadObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { getModelToken } from '@nestjs/mongoose';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { Model } from 'mongoose';
import { AppModule } from '../app.module';
import { enterTenant, tenantStoreOf } from '../common/tenant-context';
import { Product, ProductDocument } from '../modules/products/schemas/product.schema';
import { TenantStorage, TenantStorageDocument } from '../modules/storage/schemas/tenant-storage.schema';
import { StorageUsageService } from '../modules/storage/storage-usage.service';
import { Tenant, TenantDocument } from '../modules/tenants/schemas/tenant.schema';
import { TenantsService } from '../modules/tenants/tenants.service';
import { formatBytes, parsePlan, planWork, productDocument } from './verdeflora-midia/plan';

/**
 * Importa a mídia da Ana (VerdeFlora) como RASCUNHOS de produto: inativos, sem
 * preço, sem estoque. A dona abre o painel, põe preço e publica.
 *
 * Os arquivos vêm prontos de `scripts/verdeflora/prepare-media.mjs` (a imagem
 * não tem ffmpeg): uma pasta com `plan.json` e `files/`.
 *
 *   node dist/database/seed-midia-verdeflora.js --dir /midia              (só mostra o plano)
 *   node dist/database/seed-midia-verdeflora.js --dir /midia --confirm    (aplica)
 *
 * Sem --confirm NADA é escrito (Mongo, storage e cota): só leituras.
 * Idempotente: produto cujo slug já existe é pulado (nunca sobrescreve o que a
 * dona editou); arquivo que já está no storage não sobe nem conta cota de novo.
 * Não apaga nada. Grava no MESMO storage e caminho do upload do painel
 * (`uploads/<loja>/<arquivo>`) e reserva a cota pelo mesmo contador atômico.
 * Exige S3_BUCKET (e S3_ENDPOINT para MinIO/R2), como a imagem do painel.
 */
function argOf(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

const CONTENT_TYPES: Record<string, string> = { webp: 'image/webp', mp4: 'video/mp4' };

async function run() {
  const logger = new Logger('MidiaVerdeflora');
  const confirm = process.argv.includes('--confirm');
  const dir = argOf('--dir');
  if (!dir) throw new Error('Informe --dir <pasta com plan.json e files/>.');
  const bucket = process.env.S3_BUCKET;
  if (!bucket) throw new Error('S3_BUCKET não definido: o import grava no mesmo storage do painel.');

  const plan = parsePlan(JSON.parse(await readFile(path.join(dir, 'plan.json'), 'utf8')));
  const s3 = new S3Client({
    region: process.env.S3_REGION ?? 'us-east-1',
    ...(process.env.S3_ENDPOINT?.trim() ? { endpoint: process.env.S3_ENDPOINT.trim(), forcePathStyle: true } : {}),
    ...(process.env.AWS_ACCESS_KEY_ID
      ? { credentials: { accessKeyId: process.env.AWS_ACCESS_KEY_ID, secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY ?? '' } }
      : {}),
  });

  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['log', 'error', 'warn'] });
  try {
    const tenantModel = app.get<Model<TenantDocument>>(getModelToken(Tenant.name));
    const productModel = app.get<Model<ProductDocument>>(getModelToken(Product.name));
    const tenants = app.get(TenantsService);
    const usage = app.get(StorageUsageService);
    const storageModel = app.get<Model<TenantStorageDocument>>(getModelToken(TenantStorage.name));

    const tenant = await tenantModel.findOne({ slug: plan.tenantSlug });
    if (!tenant) throw new Error(`A loja "${plan.tenantSlug}" não existe: nada feito.`);
    enterTenant(tenantStoreOf(tenant));
    const segment = String(tenant._id).toLowerCase();
    const prefix = `uploads/${segment}/`;

    const existingSlugs = new Set((await productModel.find({ slug: { $in: plan.products.map((p) => p.slug) } }).select('slug').lean()).map((p) => p.slug));
    const stored = new Set<string>();
    for (const file of plan.files) {
      try {
        await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: prefix + file.name }));
        stored.add(file.name);
      } catch (err) {
        if ((err as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode !== 404) throw err;
      }
    }

    const work = planWork(plan, existingSlugs, stored);
    const quota = tenants.limitsFor(tenant.effectivePlan).maxStorageBytes;
    const measured = await measureUsage(s3, bucket, prefix);
    const counter = await currentCounter(storageModel);

    logger.log(`Loja ${plan.tenantSlug} (${segment}): plano efetivo ${tenant.effectivePlan}; cota ${formatBytes(quota)}.`);
    logger.log(`Uso no storage hoje: ${formatBytes(measured)} medidos; contador de cota: ${counter === null ? 'ainda não semeado' : formatBytes(counter)}.`);
    logger.log(`Produtos já existentes na loja: ${await productModel.countDocuments({})}.`);
    for (const { product, action } of work.products) {
      const media = `${product.images.length} foto(s)${product.videos.length ? `, ${product.videos.length} vídeo(s)` : ''}`;
      logger.log(`  ${action === 'create' ? 'CRIA ' : 'pula '} [${product.category}] ${product.name} (${product.slug}) — ${media}`);
    }
    logger.log(`Arquivos usados: ${work.needed.length}; já no storage: ${work.alreadyStored.length}; a subir: ${work.toUpload.length} (${formatBytes(work.bytesToUpload)}).`);
    logger.log(`Cota depois: ${formatBytes(measured + work.bytesToUpload)} de ${formatBytes(quota)} (${(((measured + work.bytesToUpload) / quota) * 100).toFixed(1)}%).`);
    for (const skipped of plan.excluded) logger.log(`  fora do plano: ${skipped.file} — ${skipped.reason}`);
    if (measured + work.bytesToUpload > quota) throw new Error('A mídia não cabe na cota da loja: nada feito.');
    if (!confirm) {
      logger.log('Nada feito: passe --confirm para aplicar.');
      return;
    }

    // 1) Arquivos: reserva a cota (só do que sobe de fato) e grava. Falhou? devolve.
    for (const file of work.toUpload) {
      const body = await readFile(path.join(dir, 'files', file.name));
      if (body.length !== file.bytes) throw new Error(`${file.name}: tamanho em disco difere do plano.`);
      const reserved = await usage.reserve(file.bytes, quota, measured);
      if (reserved.status !== 'ok') throw new Error(`Cota esgotada ao subir ${file.name}.`);
      try {
        await s3.send(new PutObjectCommand({
          Bucket: bucket,
          Key: prefix + file.name,
          Body: body,
          ContentLength: body.length,
          ContentType: CONTENT_TYPES[file.name.split('.').pop()!],
          ContentDisposition: 'inline',
          CacheControl: 'public, max-age=31536000, immutable',
          ...(process.env.S3_ENDPOINT?.trim() ? {} : { ServerSideEncryption: 'AES256' as const }),
          Metadata: { tenant: segment },
        }));
      } catch (err) {
        await usage.release(file.bytes);
        throw err;
      }
    }
    logger.log(`Storage: ${work.toUpload.length} arquivo(s) enviados.`);

    // 2) Produtos: um a um, do último para o primeiro (a vitrine ordena por createdAt desc,
    //    então o mais recente do Instagram fica no topo).
    let created = 0;
    for (const { product, action } of [...work.products].reverse()) {
      if (action !== 'create') continue;
      await productModel.create(productDocument(product, segment));
      created++;
    }
    logger.log(`Feito: ${created} produto(s) criados como rascunho; total na loja: ${await productModel.countDocuments({})}; contador de cota: ${formatBytes((await currentCounter(storageModel)) ?? 0)}.`);
  } catch (err) {
    logger.error('Falha no import da mídia da VerdeFlora', err as Error);
    process.exitCode = 1;
  } finally {
    await app.close();
  }
}

/** Soma o que já está no prefixo da loja: a mesma medição que o painel faz para semear o contador. */
async function measureUsage(s3: S3Client, bucket: string, prefix: string): Promise<number> {
  let total = 0;
  let token: string | undefined;
  do {
    const page = await s3.send(new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix, ContinuationToken: token }));
    for (const object of page.Contents ?? []) total += object.Size ?? 0;
    token = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (token);
  return total;
}

/** Lê o contador sem escrever nada (nem o `$inc: 0` de uma reserva vazia): o dry-run é só leitura. */
async function currentCounter(model: Model<TenantStorageDocument>): Promise<number | null> {
  const doc = await model.findOne().select('usedBytes initialized').lean().exec();
  return doc?.initialized ? doc.usedBytes : null;
}

void run();
