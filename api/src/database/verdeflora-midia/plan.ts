import { PRODUCT_CATEGORIES, ProductCategory } from '../../modules/products/schemas/product.schema';

/**
 * Plano de importação da mídia da VerdeFlora, gerado por
 * `scripts/verdeflora/prepare-media.mjs` (na máquina de quem importa, com
 * ffmpeg). Este módulo só LÊ o plano e decide o que fazer; não toca em banco
 * nem em storage, para ser testável.
 */
export interface PlanVideo {
  file: string;
  poster: string;
  durationSec: number;
  bytes: number;
}

export interface PlanProduct {
  slug: string;
  name: string;
  category: ProductCategory;
  shortDescription: string;
  description: string;
  /** Nomes de arquivo (em `files/`); o primeiro é a capa. */
  images: string[];
  videos: PlanVideo[];
}

export interface PlanFile {
  name: string;
  bytes: number;
}

export interface MediaPlan {
  tenantSlug: string;
  excluded: { file: string; reason: string }[];
  products: PlanProduct[];
  files: PlanFile[];
  totalBytes: number;
}

const FILE_NAME = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}\.(webp|mp4)$/;

export class InvalidPlanError extends Error {}

/** Valida o JSON do plano. Recusa na primeira inconsistência, com a causa. */
export function parsePlan(raw: unknown): MediaPlan {
  const plan = raw as MediaPlan;
  if (!plan || typeof plan !== 'object') throw new InvalidPlanError('Plano vazio.');
  if (!plan.tenantSlug) throw new InvalidPlanError('Plano sem tenantSlug.');
  if (!Array.isArray(plan.products) || plan.products.length === 0) {
    throw new InvalidPlanError('Plano sem produtos.');
  }
  const sizes = new Map<string, number>();
  for (const file of plan.files ?? []) {
    if (!FILE_NAME.test(file.name)) throw new InvalidPlanError(`Nome de arquivo inválido: ${file.name}`);
    if (!Number.isInteger(file.bytes) || file.bytes <= 0) throw new InvalidPlanError(`Tamanho inválido: ${file.name}`);
    sizes.set(file.name, file.bytes);
  }
  const slugs = new Set<string>();
  for (const product of plan.products) {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(product.slug ?? '')) throw new InvalidPlanError(`Slug inválido: ${product.slug}`);
    if (slugs.has(product.slug)) throw new InvalidPlanError(`Slug repetido: ${product.slug}`);
    slugs.add(product.slug);
    if (!(PRODUCT_CATEGORIES as readonly string[]).includes(product.category)) {
      throw new InvalidPlanError(`${product.slug}: categoria inválida (${product.category})`);
    }
    if (product.name.trim().length < 2 || product.shortDescription.length < 10 || product.shortDescription.length > 200 || product.description.length < 10) {
      throw new InvalidPlanError(`${product.slug}: nome ou descrições fora dos limites do cadastro`);
    }
    if (product.images.length === 0) throw new InvalidPlanError(`${product.slug}: sem foto`);
    if (product.videos.length > 3) throw new InvalidPlanError(`${product.slug}: mais de 3 vídeos`);
    for (const video of product.videos) {
      if (video.durationSec < 0.5 || video.durationSec > 30) throw new InvalidPlanError(`${product.slug}: duração de vídeo fora de 0,5–30 s`);
    }
    const used = [...product.images, ...product.videos.flatMap((v) => [v.file, v.poster])];
    for (const name of used) {
      if (!sizes.has(name)) throw new InvalidPlanError(`${product.slug}: arquivo ${name} não está na lista de arquivos`);
    }
  }
  return plan;
}

export interface PlannedProduct {
  product: PlanProduct;
  action: 'create' | 'skip-exists';
}

export interface Work {
  products: PlannedProduct[];
  /** Arquivos que os produtos a criar usam. */
  needed: PlanFile[];
  /** Os que ainda não estão no storage (só estes ocupam cota). */
  toUpload: PlanFile[];
  alreadyStored: PlanFile[];
  bytesToUpload: number;
}

/**
 * O que falta fazer, dado o que já existe. Idempotência: produto cujo slug já
 * existe é PULADO (inclusive o que a dona renomeou ou editou: nunca sobrescreve),
 * e arquivo que já está no storage não sobe nem conta cota de novo.
 */
export function planWork(plan: MediaPlan, existingSlugs: ReadonlySet<string>, storedFiles: ReadonlySet<string>): Work {
  const sizes = new Map(plan.files.map((f) => [f.name, f.bytes]));
  const products = plan.products.map<PlannedProduct>((product) => ({
    product,
    action: existingSlugs.has(product.slug) ? 'skip-exists' : 'create',
  }));
  const neededNames = new Set<string>();
  for (const { product, action } of products) {
    if (action !== 'create') continue;
    for (const name of [...product.images, ...product.videos.flatMap((v) => [v.file, v.poster])]) neededNames.add(name);
  }
  const needed = [...neededNames].map((name) => ({ name, bytes: sizes.get(name)! }));
  const toUpload = needed.filter((f) => !storedFiles.has(f.name));
  return {
    products,
    needed,
    toUpload,
    alreadyStored: needed.filter((f) => storedFiles.has(f.name)),
    bytesToUpload: toUpload.reduce((sum, f) => sum + f.bytes, 0),
  };
}

/** Documento do produto: RASCUNHO (inativo, sem preço, sem estoque) para a dona precificar e publicar. */
export function productDocument(product: PlanProduct, tenantSegment: string) {
  const url = (name: string) => `/uploads/${tenantSegment}/${name}`;
  return {
    slug: product.slug,
    name: product.name,
    shortDescription: product.shortDescription,
    description: product.description,
    category: product.category,
    price: 0,
    discountPrice: null,
    images: product.images.map(url),
    videos: product.videos.map((v) => ({ url: url(v.file), posterUrl: url(v.poster), durationSec: v.durationSec })),
    stock: 0,
    isActive: false,
    isFeatured: false,
  };
}

export function formatBytes(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`;
}
