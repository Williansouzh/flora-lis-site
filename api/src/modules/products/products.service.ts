import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { slugify } from 'src/common/slugify';
import { currentTenant } from 'src/common/tenant-context';
import { ApiEntity } from 'src/common/schema.helpers';
import { TransactionRunner } from 'src/common/transaction.runner';
import { randomUUID } from 'node:crypto';
import { Types } from 'mongoose';
import { CategoriesRepository } from '../catalog/categories.repository';
import { CollectionProductsRepository } from '../catalog/collection-products.repository';
import { CollectionsRepository } from '../catalog/collections.repository';
import { TenantsService } from '../tenants/tenants.service';
import { OutboxRepository } from '../outbox/outbox.repository';
import { OutboxEventType } from '../outbox/schemas/outbox-event.schema';
import {
  CreateProductDto,
  ProductVariantDto,
} from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { QueryProductDto } from './dto/query-product.dto';
import {
  Product,
  ProductDocument,
  ProductVariant,
  PRODUCT_CATEGORIES,
  ProductCategory,
  VariantInventoryPolicy,
  VariantProductionPolicy,
} from './schemas/product.schema';
import { ProductFilter, ProductsRepository } from './products.repository';
import { ProductAvailabilityService } from './product-availability.service';
import { createVariantId, normalizeVariantSku } from './product-variants';

interface VariantEvent {
  type: Extract<
    OutboxEventType,
    | 'catalog.variant.created'
    | 'catalog.variant.updated'
    | 'catalog.variant.disabled'
  >;
  variant: ProductVariant;
  changedFields?: string[];
}

@Injectable()
export class ProductsService {
  constructor(
    private readonly repo: ProductsRepository,
    private readonly tenants: TenantsService,
    private readonly tx: TransactionRunner,
    private readonly outbox: OutboxRepository,
    private readonly categories: CategoriesRepository,
    private readonly collections: CollectionsRepository,
    private readonly collectionProducts: CollectionProductsRepository,
    private readonly availability: ProductAvailabilityService,
  ) {}

  async findAll(query: QueryProductDto): Promise<ProductDocument[]> {
    const filter = await this.resolveFilter(query, true);
    return this.repo.findAll(filter);
  }

  async findAllPaginated(query: QueryProductDto): Promise<{
    products: ApiEntity<Product>[];
    total: number;
    page: number;
    limit: number;
    pages: number;
  }> {
    const filter = await this.resolveFilter(query, true);
    const page = query.page ?? 1;
    const limit = query.limit ?? 12;
    const { items, total } = await this.repo.findAllPaginated(filter, page, limit);
    return {
      products: await this.availability.decorate(items),
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    };
  }

  /** Lista para o painel admin — inclui `cost` (margem). */
  async findAllManaged(): Promise<ProductDocument[]> {
    return this.repo.findAll({}, true);
  }

  /** Lista paginada para o painel admin (inclui `cost`). */
  async findAllManagedPaginated(query: QueryProductDto): Promise<{
    products: ApiEntity<Product>[];
    total: number;
    page: number;
    limit: number;
    pages: number;
  }> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const filter = await this.resolveFilter(query, false);
    const { items, total } = await this.repo.findAllPaginated(
      filter,
      page,
      limit,
      true,
    );
    return {
      products: await this.availability.decorate(items),
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    };
  }

  /**
   * Produto da vitrine, já com a disponibilidade anexada — é por ela que os
   * consumidores devem decidir "esgotado", não mais pelo campo legado.
   */
  async findBySlug(slug: string) {
    const product = await this.repo.findBySlug(slug);
    if (!product) throw new NotFoundException('Produto não encontrado.');
    return this.availability.decorateOne(
      product.toJSON() as Record<string, unknown>,
    );
  }

  /** Documento cru, para os fluxos internos que precisam do modelo. */
  async findDocumentBySlug(slug: string): Promise<ProductDocument> {
    const product = await this.repo.findBySlug(slug);
    if (!product) throw new NotFoundException('Produto não encontrado.');
    return product;
  }

  async create(dto: CreateProductDto): Promise<ProductDocument> {
    await this.assertPlanAllowsNewProduct();
    this.assertDiscount(dto.price, dto.discountPrice);
    const variants = this.prepareVariants(dto.variants);
    const categoryIds = await this.resolveCategoryIds(
      dto.categoryIds,
      dto.category,
    );
    this.assertUniqueVariants(variants);
    await this.assertVariantSkusAvailable(variants);
    this.assertImagesWithinPlan(dto.images);
    const slug = dto.slug?.trim() ? dto.slug : slugify(dto.name);
    await this.assertSlugAvailable(slug);
    return this.tx.run(async (session) => {
      const product = await this.repo.create(
        {
          ...dto,
          categoryIds,
          variants,
          slug,
          discountPrice: dto.discountPrice ?? null,
        },
        session,
      );
      await this.enqueueVariantEvents(
        product.id,
        variants.map((variant) => ({
          type: 'catalog.variant.created' as const,
          variant,
        })),
        randomUUID(),
        session,
      );
      return product;
    });
  }

  async update(id: string, dto: UpdateProductDto): Promise<ProductDocument> {
    const current = await this.repo.findById(id);
    if (!current) throw new NotFoundException('Produto não encontrado.');

    const price = dto.price ?? current.price;
    const discountPrice =
      dto.discountPrice !== undefined ? dto.discountPrice : current.discountPrice;
    this.assertDiscount(price, discountPrice);
    const variants = dto.variants
      ? this.prepareVariants(dto.variants, current.variants)
      : undefined;
    const categoryIds =
      dto.categoryIds !== undefined || dto.category !== undefined
        ? await this.resolveCategoryIds(dto.categoryIds, dto.category)
        : undefined;
    if (variants) {
      this.assertUniqueVariants(variants);
      await this.assertVariantSkusAvailable(variants, id);
    }
    this.assertImagesWithinPlan(dto.images);

    const slug = dto.slug?.trim()
      ? dto.slug
      : dto.name
        ? slugify(dto.name)
        : current.slug;
    if (slug !== current.slug) await this.assertSlugAvailable(slug);

    return this.tx.run(async (session) => {
      const {
        variants: ignoredVariants,
        categoryIds: ignoredCategoryIds,
        ...productChanges
      } = dto;
      void ignoredVariants;
      void ignoredCategoryIds;
      const updated = await this.repo.update(
        id,
        {
          ...productChanges,
          ...(variants ? { variants } : {}),
          ...(categoryIds ? { categoryIds } : {}),
          slug,
        },
        session,
      );
      if (!updated) throw new NotFoundException('Produto não encontrado.');
      if (variants) {
        await this.enqueueVariantEvents(
          updated.id,
          this.variantEvents(current.variants, variants),
          randomUUID(),
          session,
        );
      }
      return updated;
    });
  }

  async remove(id: string): Promise<void> {
    const current = await this.repo.findById(id);
    if (!current) throw new NotFoundException('Produto não encontrado.');

    await this.tx.run(async (session) => {
      const affectedCollections =
        await this.collectionProducts.findCollectionIdsByProduct(id, session);
      await this.collectionProducts.deleteByProduct(id, session);
      const ok = await this.repo.delete(id, session);
      if (!ok) throw new NotFoundException('Produto não encontrado.');
      await this.enqueueVariantEvents(
        current.id,
        current.variants.map((variant) => ({
          type: 'catalog.variant.disabled' as const,
          variant: this.disabledVariant(variant),
          changedFields: ['isActive'],
        })),
        randomUUID(),
        session,
      );
      for (const collectionId of affectedCollections) {
        await this.outbox.enqueue(
          {
            type: 'catalog.collection.membership-changed',
            aggregateId: collectionId,
            deduplicationKey:
              `catalog.collection.membership-changed:${collectionId}:` +
              `${id}:${randomUUID()}`,
            payload: { collectionId, removedProductId: id },
          },
          session,
        );
      }
    });
  }

  private assertUniqueVariants(variants?: ProductVariant[]): void {
    if (!variants?.length) return;
    const labels = variants.map((v) => v.label.trim().toLowerCase());
    if (new Set(labels).size !== labels.length) {
      throw new BadRequestException('As variações não podem ter nomes repetidos.');
    }
    const ids = variants.map((variant) => variant.id);
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException('As variações não podem ter IDs repetidos.');
    }
    const skus = variants
      .map((variant) => variant.sku)
      .filter((sku): sku is string => Boolean(sku));
    if (new Set(skus).size !== skus.length) {
      throw new BadRequestException('As variações não podem ter SKUs repetidos.');
    }
  }

  private async resolveFilter(
    query: QueryProductDto,
    publicRead: boolean,
  ): Promise<ProductFilter> {
    const filter: ProductFilter = {
      search: query.search,
      onlyActive: query.onlyActive === 'true',
      onlyFeatured: query.onlyFeatured === 'true',
      minPrice: query.minPrice,
      maxPrice: query.maxPrice,
    };
    if (query.category) {
      const legacy = PRODUCT_CATEGORIES.includes(
        query.category as ProductCategory,
      )
        ? (query.category as ProductCategory)
        : undefined;
      const category = await this.categories.findBySlug(query.category);
      if (category && (!publicRead || category.isActive)) {
        filter.categoryId = category.id;
        filter.category = legacy;
      } else if (!category && legacy) {
        // Compatibilidade antes/depois do backfill enquanto o enum existir.
        filter.category = legacy;
      } else {
        filter.noMatch = true;
      }
    }
    if (query.collection) {
      const collection = await this.collections.findBySlug(query.collection);
      if (!collection || (publicRead && !collection.isVisibleNow)) {
        filter.noMatch = true;
      } else {
        filter.orderedProductIds =
          await this.collectionProducts.findProductIds(collection.id);
      }
    }
    return filter;
  }

  private async resolveCategoryIds(
    requested: string[] | undefined,
    legacyCategory: ProductCategory | undefined,
  ): Promise<Types.ObjectId[]> {
    if (requested?.length) {
      const unique = [...new Set(requested)];
      if (unique.length !== requested.length) {
        throw new BadRequestException('Categorias não podem ser repetidas.');
      }
      const categories = await this.categories.findManyByIds(unique);
      if (
        categories.length !== unique.length ||
        categories.some((category) => !category.isActive)
      ) {
        throw new BadRequestException(
          'Uma das categorias não existe, pertence a outra loja ou está inativa.',
        );
      }
      return unique.map((id) => new Types.ObjectId(id));
    }
    if (!legacyCategory) return [];
    const category = await this.categories.findBySlug(legacyCategory);
    return category?.isActive ? [category._id] : [];
  }

  private prepareVariants(
    incoming: ProductVariantDto[] | undefined,
    current: ProductVariant[] = [],
  ): ProductVariant[] {
    if (!incoming?.length) return [];
    const byId = new Map(current.map((variant) => [variant.id, variant]));
    const byLabel = new Map(
      current.map((variant) => [variant.label.trim().toLowerCase(), variant]),
    );
    const claimed = new Set<string>();

    return incoming.map((input) => {
      let existing: ProductVariant | undefined;
      if (input.id) {
        existing = byId.get(input.id);
        if (current.length && !existing) {
          throw new BadRequestException(
            `A variação "${input.label}" não pertence a este produto.`,
          );
        }
      } else {
        const labelMatch = byLabel.get(input.label.trim().toLowerCase());
        if (labelMatch && !claimed.has(labelMatch.id)) existing = labelMatch;
      }

      const id = existing?.id ?? input.id ?? createVariantId();
      claimed.add(id);
      const sku = normalizeVariantSku(input.sku ?? existing?.sku);
      return {
        id,
        ...(sku ? { sku } : {}),
        label: input.label.trim(),
        price: input.price,
        isActive: input.isActive ?? existing?.isActive ?? true,
        inventoryPolicy:
          input.inventoryPolicy ??
          existing?.inventoryPolicy ??
          ('shared_product' satisfies VariantInventoryPolicy),
        productionPolicy:
          existing?.productionPolicy ??
          ('finished_good' satisfies VariantProductionPolicy),
      };
    });
  }

  private async assertVariantSkusAvailable(
    variants: ProductVariant[],
    excludeProductId?: string,
  ): Promise<void> {
    const skus = variants
      .map((variant) => variant.sku)
      .filter((sku): sku is string => Boolean(sku));
    if (!skus.length) return;
    const conflict = await this.repo.findByVariantSkus(skus, excludeProductId);
    if (conflict) {
      throw new BadRequestException(
        'Já existe uma variação com um dos SKUs informados.',
      );
    }
  }

  private variantEvents(
    before: ProductVariant[],
    after: ProductVariant[],
  ): VariantEvent[] {
    const previous = new Map(before.map((variant) => [variant.id, variant]));
    const next = new Map(after.map((variant) => [variant.id, variant]));
    const events: VariantEvent[] = [];

    for (const variant of after) {
      const old = previous.get(variant.id);
      if (!old) {
        events.push({ type: 'catalog.variant.created', variant });
        continue;
      }
      const changedFields = (
        [
          'sku',
          'label',
          'price',
          'isActive',
          'inventoryPolicy',
        ] as const
      ).filter((field) => old[field] !== variant[field]);
      if (!changedFields.length) continue;
      events.push({
        type:
          old.isActive && !variant.isActive
            ? 'catalog.variant.disabled'
            : 'catalog.variant.updated',
        variant,
        changedFields,
      });
    }

    for (const variant of before) {
      if (!next.has(variant.id)) {
        events.push({
          type: 'catalog.variant.disabled',
          variant: this.disabledVariant(variant),
          changedFields: ['isActive'],
        });
      }
    }
    return events;
  }

  /** Converte inclusive subdocumentos Mongoose em um snapshot sem internals. */
  private disabledVariant(variant: ProductVariant): ProductVariant {
    return {
      id: variant.id,
      ...(variant.sku ? { sku: variant.sku } : {}),
      label: variant.label,
      price: variant.price,
      isActive: false,
      inventoryPolicy: variant.inventoryPolicy,
      productionPolicy: variant.productionPolicy,
    };
  }

  private async enqueueVariantEvents(
    productId: string,
    events: VariantEvent[],
    operationId: string,
    session?: Parameters<OutboxRepository['enqueue']>[1],
  ): Promise<void> {
    for (const event of events) {
      await this.outbox.enqueue(
        {
          type: event.type,
          aggregateId: productId,
          deduplicationKey: `${event.type}:${productId}:${event.variant.id}:${operationId}`,
          payload: {
            productId,
            variantId: event.variant.id,
            sku: event.variant.sku ?? null,
            label: event.variant.label,
            price: event.variant.price,
            isActive: event.variant.isActive,
            inventoryPolicy: event.variant.inventoryPolicy,
            productionPolicy: event.variant.productionPolicy,
            ...(event.changedFields
              ? { changedFields: event.changedFields }
              : {}),
          },
        },
        session,
      );
    }
  }

  /** Regra de negócio: o preço promocional deve ser menor que o original. */
  private assertDiscount(price: number, discountPrice?: number | null): void {
    if (discountPrice != null && discountPrice >= price) {
      throw new BadRequestException(
        'O preço promocional deve ser menor que o preço original.',
      );
    }
  }

  private async assertSlugAvailable(slug: string): Promise<void> {
    const existing = await this.repo.findBySlug(slug);
    if (existing) {
      throw new BadRequestException(`Já existe um produto com o slug "${slug}".`);
    }
  }

  /** Limite de fotos por produto conforme o plano do SaaS. */
  private assertImagesWithinPlan(images?: string[]): void {
    if (!images?.length) return;
    const tenant = currentTenant();
    if (!tenant) return; // sem contexto (scripts) não há o que limitar
    const { maxImagesPerProduct } = this.tenants.limitsFor(tenant.plan);
    if (images.length > maxImagesPerProduct) {
      throw new ForbiddenException(
        `Seu plano permite até ${maxImagesPerProduct} fotos por produto. ` +
          'Faça upgrade para o plano Profissional para adicionar mais.',
      );
    }
  }

  /** Limite de catálogo por plano do SaaS (free tem teto de produtos). */
  private async assertPlanAllowsNewProduct(): Promise<void> {
    const tenant = currentTenant();
    if (!tenant) return; // sem contexto (scripts) não há o que limitar
    const { maxProducts } = this.tenants.limitsFor(tenant.plan);
    if (maxProducts === null) return;
    const count = await this.repo.countAll();
    if (count >= maxProducts) {
      throw new ForbiddenException(
        `Seu plano permite até ${maxProducts} produtos. Faça upgrade para o plano Profissional para cadastrar mais.`,
      );
    }
  }
}
