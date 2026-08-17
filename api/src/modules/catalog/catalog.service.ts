import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { ClientSession } from 'mongoose';
import { slugify } from 'src/common/slugify';
import { TransactionRunner } from 'src/common/transaction.runner';
import { OutboxRepository } from '../outbox/outbox.repository';
import { OutboxEventType } from '../outbox/schemas/outbox-event.schema';
import { ProductsRepository } from '../products/products.repository';
import { CategoriesRepository } from './categories.repository';
import { CollectionProductsRepository } from './collection-products.repository';
import { CollectionsRepository } from './collections.repository';
import {
  CreateCategoryDto,
  CreateCollectionDto,
  UpdateCategoryDto,
  UpdateCollectionDto,
} from './dto/catalog.dto';
import { CategoryDocument } from './schemas/category.schema';
import { Collection, CollectionDocument } from './schemas/collection.schema';

type CatalogEventType = Extract<
  OutboxEventType,
  | 'catalog.category.created'
  | 'catalog.category.updated'
  | 'catalog.category.disabled'
  | 'catalog.category.deleted'
  | 'catalog.collection.created'
  | 'catalog.collection.updated'
  | 'catalog.collection.disabled'
  | 'catalog.collection.deleted'
  | 'catalog.collection.membership-changed'
>;

@Injectable()
export class CatalogService {
  constructor(
    private readonly categories: CategoriesRepository,
    private readonly collections: CollectionsRepository,
    private readonly memberships: CollectionProductsRepository,
    private readonly products: ProductsRepository,
    private readonly tx: TransactionRunner,
    private readonly outbox: OutboxRepository,
  ) {}

  findPublicCategories() {
    return this.categories.findAll(true);
  }

  findAllCategories() {
    return this.categories.findAll(false);
  }

  async findCategory(id: string) {
    const category = await this.categories.findById(id);
    if (!category) throw new NotFoundException('Categoria não encontrada.');
    return category;
  }

  async createCategory(dto: CreateCategoryDto) {
    const slug = dto.slug?.trim() || slugify(dto.name);
    try {
      return await this.tx.run(async (session) => {
        const category = await this.categories.create(
          {
            name: dto.name.trim(),
            slug,
            description: dto.description?.trim() ?? '',
            isActive: dto.isActive ?? true,
          },
          session,
        );
        await this.enqueueCategory('catalog.category.created', category, session);
        return category;
      });
    } catch (error) {
      this.rethrowSlugConflict(error, 'categoria');
    }
  }

  async updateCategory(id: string, dto: UpdateCategoryDto) {
    const current = await this.findCategory(id);
    const slug = dto.slug?.trim()
      ? dto.slug
      : dto.name
        ? slugify(dto.name)
        : current.slug;
    try {
      return await this.tx.run(async (session) => {
        const category = await this.categories.update(
          id,
          {
            ...dto,
            ...(dto.name ? { name: dto.name.trim() } : {}),
            ...(dto.description !== undefined
              ? { description: dto.description.trim() }
              : {}),
            slug,
          },
          session,
        );
        if (!category) throw new NotFoundException('Categoria não encontrada.');
        await this.enqueueCategory(
          current.isActive && !category.isActive
            ? 'catalog.category.disabled'
            : 'catalog.category.updated',
          category,
          session,
        );
        return category;
      });
    } catch (error) {
      this.rethrowSlugConflict(error, 'categoria');
    }
  }

  async deleteCategory(id: string): Promise<void> {
    const category = await this.findCategory(id);
    if ((await this.products.countByCategory(id)) > 0) {
      throw new ConflictException(
        'A categoria possui produtos vinculados e não pode ser removida.',
      );
    }
    await this.tx.run(async (session) => {
      if (!(await this.categories.delete(id, session))) {
        throw new NotFoundException('Categoria não encontrada.');
      }
      await this.enqueueCategory('catalog.category.deleted', category, session);
    });
  }

  async findPublicCollections() {
    const collections = await this.collections.findAll(true);
    return collections.filter((collection) => collection.isVisibleNow);
  }

  findAllCollections() {
    return this.collections.findAll(false);
  }

  async findCollection(id: string) {
    const collection = await this.collections.findById(id);
    if (!collection) throw new NotFoundException('Coleção não encontrada.');
    const productIds = await this.memberships.findProductIds(id);
    return { collection, productIds };
  }

  async findPublicCollection(slug: string) {
    const collection = await this.collections.findBySlug(slug);
    if (!collection || !collection.isVisibleNow) {
      throw new NotFoundException('Coleção não encontrada.');
    }
    const productIds = await this.memberships.findProductIds(collection.id);
    const products = await this.products.findManyByIds(productIds);
    return { collection, products };
  }

  async createCollection(dto: CreateCollectionDto) {
    const slug = dto.slug?.trim() || slugify(dto.name);
    const model = this.collectionModel(dto, slug);
    this.assertWindow(model.startsAt, model.endsAt);
    try {
      return await this.tx.run(async (session) => {
        const collection = await this.collections.create(model, session);
        await this.enqueueCollection(
          'catalog.collection.created',
          collection,
          session,
        );
        return collection;
      });
    } catch (error) {
      this.rethrowSlugConflict(error, 'coleção');
    }
  }

  async updateCollection(id: string, dto: UpdateCollectionDto) {
    const { collection: current } = await this.findCollection(id);
    const slug = dto.slug?.trim()
      ? dto.slug
      : dto.name
        ? slugify(dto.name)
        : current.slug;
    const changes = this.collectionModel(dto, slug);
    const startsAt =
      changes.startsAt !== undefined ? changes.startsAt : current.startsAt;
    const endsAt = changes.endsAt !== undefined ? changes.endsAt : current.endsAt;
    this.assertWindow(startsAt, endsAt);
    try {
      return await this.tx.run(async (session) => {
        const collection = await this.collections.update(id, changes, session);
        if (!collection) throw new NotFoundException('Coleção não encontrada.');
        await this.enqueueCollection(
          current.isActive && !collection.isActive
            ? 'catalog.collection.disabled'
            : 'catalog.collection.updated',
          collection,
          session,
        );
        return collection;
      });
    } catch (error) {
      this.rethrowSlugConflict(error, 'coleção');
    }
  }

  async replaceCollectionProducts(id: string, productIds: string[]) {
    const { collection } = await this.findCollection(id);
    if (new Set(productIds).size !== productIds.length) {
      throw new BadRequestException('Produtos não podem ser repetidos na coleção.');
    }
    const existing = await this.products.findExistingIds(productIds);
    if (existing.length !== productIds.length) {
      throw new BadRequestException(
        'A coleção referencia produto inexistente ou de outra loja.',
      );
    }
    await this.tx.run(async (session) => {
      await this.memberships.replace(id, productIds, session);
      await this.enqueueCollection(
        'catalog.collection.membership-changed',
        collection,
        session,
        { productIds },
      );
    });
    return { collection, productIds };
  }

  async deleteCollection(id: string): Promise<void> {
    const { collection } = await this.findCollection(id);
    await this.tx.run(async (session) => {
      await this.memberships.deleteByCollection(id, session);
      if (!(await this.collections.delete(id, session))) {
        throw new NotFoundException('Coleção não encontrada.');
      }
      await this.enqueueCollection(
        'catalog.collection.deleted',
        collection,
        session,
      );
    });
  }

  private collectionModel(
    dto: CreateCollectionDto | UpdateCollectionDto,
    slug: string,
  ): Partial<Collection> {
    return {
      slug,
      ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
      ...(dto.description !== undefined
        ? { description: dto.description.trim() }
        : {}),
      ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      ...(dto.startsAt !== undefined
        ? { startsAt: dto.startsAt ? new Date(dto.startsAt) : null }
        : {}),
      ...(dto.endsAt !== undefined
        ? { endsAt: dto.endsAt ? new Date(dto.endsAt) : null }
        : {}),
    };
  }

  private assertWindow(startsAt?: Date | null, endsAt?: Date | null): void {
    if (startsAt && endsAt && endsAt.getTime() <= startsAt.getTime()) {
      throw new BadRequestException('A data de término deve ser após o início.');
    }
  }

  private enqueueCategory(
    type: CatalogEventType,
    category: CategoryDocument,
    session?: ClientSession,
  ) {
    return this.outbox.enqueue(
      {
        type,
        aggregateId: category.id,
        deduplicationKey: `${type}:${category.id}:${randomUUID()}`,
        payload: {
          categoryId: category.id,
          name: category.name,
          slug: category.slug,
          isActive: category.isActive,
        },
      },
      session,
    );
  }

  private enqueueCollection(
    type: CatalogEventType,
    collection: CollectionDocument,
    session?: ClientSession,
    extra: Record<string, unknown> = {},
  ) {
    return this.outbox.enqueue(
      {
        type,
        aggregateId: collection.id,
        deduplicationKey: `${type}:${collection.id}:${randomUUID()}`,
        payload: {
          collectionId: collection.id,
          name: collection.name,
          slug: collection.slug,
          isActive: collection.isActive,
          startsAt: collection.startsAt?.toISOString() ?? null,
          endsAt: collection.endsAt?.toISOString() ?? null,
          ...extra,
        },
      },
      session,
    );
  }

  private rethrowSlugConflict(error: unknown, entity: string): never {
    if ((error as { code?: number }).code === 11000) {
      throw new ConflictException(`Já existe uma ${entity} com este endereço.`);
    }
    throw error;
  }
}

