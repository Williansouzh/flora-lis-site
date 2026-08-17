import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { ClientSession } from 'mongoose';
import { TransactionRunner } from 'src/common/transaction.runner';
import { OutboxRepository } from '../outbox/outbox.repository';
import { ProductsRepository } from '../products/products.repository';
import {
  CreateInventoryItemDto,
  QueryInventoryItemDto,
  UpdateInventoryItemDto,
} from './dto/inventory-item.dto';
import { InventoryItemsRepository } from './inventory-items.repository';
import {
  InventoryItem,
  InventoryItemDocument,
  InventoryItemType,
  InventoryUnit,
} from './schemas/inventory-item.schema';
import { VariantInventoryLinkDocument } from './schemas/variant-inventory-link.schema';
import { VariantInventoryLinksRepository } from './variant-inventory-links.repository';

type InventoryEventType =
  | 'inventory.item.created'
  | 'inventory.item.updated'
  | 'inventory.item.disabled';

interface InventoryItemState {
  code: string;
  name: string;
  type: InventoryItemType;
  unit: InventoryUnit;
  lotTracked: boolean;
  defaultShelfLifeDays: number | null;
  isActive: boolean;
}

@Injectable()
export class InventoryService {
  constructor(
    private readonly items: InventoryItemsRepository,
    private readonly links: VariantInventoryLinksRepository,
    private readonly products: ProductsRepository,
    private readonly tx: TransactionRunner,
    private readonly outbox: OutboxRepository,
  ) {}

  async findAll(query: QueryInventoryItemDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const { items, total } = await this.items.findAllPaginated(
      {
        search: query.search,
        type: query.type,
        unit: query.unit,
        onlyActive: query.onlyActive === 'true',
      },
      page,
      limit,
    );
    return {
      inventoryItems: items,
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    };
  }

  async create(dto: CreateInventoryItemDto): Promise<InventoryItemDocument> {
    const state = this.createState(dto);
    this.assertLotPolicy(state);
    await this.assertCodeAvailable(state.code);

    return this.tx.run(async (session) => {
      const item = await this.items.create(state, session);
      await this.enqueueItemEvent(
        'inventory.item.created',
        item.id,
        state,
        undefined,
        session,
      );
      return item;
    });
  }

  async update(
    id: string,
    dto: UpdateInventoryItemDto,
  ): Promise<InventoryItemDocument> {
    const current = await this.items.findById(id);
    if (!current) throw new NotFoundException('Item de inventário não encontrado.');

    const before = this.snapshot(current);
    const after = this.updatedState(before, dto);
    this.assertLotPolicy(after);
    if (after.code !== before.code) {
      await this.assertCodeAvailable(after.code, id);
    }

    const changedFields = (
      [
        'code',
        'name',
        'type',
        'unit',
        'lotTracked',
        'defaultShelfLifeDays',
        'isActive',
      ] as const
    ).filter((field) => before[field] !== after[field]);
    if (!changedFields.length) return current;

    const activeLinks = await this.links.countActiveByInventoryItem(id);
    if (activeLinks > 0 && !after.isActive) {
      throw new BadRequestException(
        'Não é possível desativar um item vinculado a variants ativas.',
      );
    }
    if (activeLinks > 0 && after.type !== 'finished_good') {
      throw new BadRequestException(
        'Item vinculado a variant deve permanecer como finished_good.',
      );
    }

    return this.tx.run(async (session) => {
      const updated = await this.items.update(id, after, session);
      if (!updated) {
        throw new NotFoundException('Item de inventário não encontrado.');
      }
      await this.enqueueItemEvent(
        before.isActive && !after.isActive
          ? 'inventory.item.disabled'
          : 'inventory.item.updated',
        updated.id,
        after,
        changedFields,
        session,
      );
      return updated;
    });
  }

  findVariantLink(
    variantId: string,
  ): Promise<VariantInventoryLinkDocument | null> {
    return this.links.findByVariantId(variantId);
  }

  async linkVariant(
    variantId: string,
    inventoryItemId: string,
  ): Promise<VariantInventoryLinkDocument> {
    const product = await this.products.findByVariantId(variantId);
    if (!product) throw new NotFoundException('Variação não encontrada.');

    const item = await this.items.findById(inventoryItemId);
    if (!item) throw new NotFoundException('Item de inventário não encontrado.');
    if (!item.isActive) {
      throw new BadRequestException('O item de inventário está desativado.');
    }
    if (item.type !== 'finished_good') {
      throw new BadRequestException(
        'Somente itens finished_good podem ser vinculados diretamente a variants.',
      );
    }
    const canonicalItemId = item.id;

    const existing = await this.links.findByVariantId(variantId);
    if (
      existing?.isActive &&
      String(existing.inventoryItemId) === canonicalItemId
    ) {
      return existing;
    }

    return this.tx.run(async (session) => {
      const link = await this.links.upsertForVariant(
        {
          productId: product.id,
          variantId,
          inventoryItemId: canonicalItemId,
          isActive: true,
        },
        session,
      );
      await this.outbox.enqueue(
        {
          type: 'catalog.variant.inventory-linked',
          aggregateId: product.id,
          deduplicationKey:
            `catalog.variant.inventory-linked:${variantId}:${randomUUID()}`,
          payload: {
            productId: product.id,
            variantId,
            inventoryItemId: canonicalItemId,
            previousInventoryItemId: existing
              ? String(existing.inventoryItemId)
              : null,
          },
        },
        session,
      );
      return link;
    });
  }

  private createState(dto: CreateInventoryItemDto): InventoryItemState {
    return {
      code: this.normalizeCode(dto.code),
      name: dto.name.trim(),
      type: dto.type,
      unit: dto.unit,
      lotTracked: dto.lotTracked ?? true,
      defaultShelfLifeDays: dto.defaultShelfLifeDays ?? null,
      isActive: dto.isActive ?? true,
    };
  }

  private updatedState(
    current: InventoryItemState,
    dto: UpdateInventoryItemDto,
  ): InventoryItemState {
    return {
      code: dto.code !== undefined ? this.normalizeCode(dto.code) : current.code,
      name: dto.name !== undefined ? dto.name.trim() : current.name,
      type: dto.type ?? current.type,
      unit: dto.unit ?? current.unit,
      lotTracked: dto.lotTracked ?? current.lotTracked,
      defaultShelfLifeDays:
        dto.defaultShelfLifeDays !== undefined
          ? dto.defaultShelfLifeDays
          : current.defaultShelfLifeDays,
      isActive: dto.isActive ?? current.isActive,
    };
  }

  private snapshot(item: InventoryItem): InventoryItemState {
    return {
      code: item.code,
      name: item.name,
      type: item.type,
      unit: item.unit,
      lotTracked: item.lotTracked,
      defaultShelfLifeDays: item.defaultShelfLifeDays,
      isActive: item.isActive,
    };
  }

  private assertLotPolicy(state: InventoryItemState): void {
    if (!state.lotTracked && state.defaultShelfLifeDays !== null) {
      throw new BadRequestException(
        'Vida útil padrão exige controle de lote ativo.',
      );
    }
  }

  private async assertCodeAvailable(code: string, excludeId?: string) {
    if (await this.items.findByCode(code, excludeId)) {
      throw new BadRequestException(
        'Já existe um item de inventário com este código.',
      );
    }
  }

  private normalizeCode(value: string): string {
    return value.trim().toUpperCase();
  }

  private enqueueItemEvent(
    type: InventoryEventType,
    itemId: string,
    state: InventoryItemState,
    changedFields?: string[],
    session?: ClientSession,
  ): Promise<unknown> {
    return this.outbox.enqueue(
      {
        type,
        aggregateId: itemId,
        deduplicationKey: `${type}:${itemId}:${randomUUID()}`,
        payload: {
          inventoryItemId: itemId,
          code: state.code,
          name: state.name,
          type: state.type,
          unit: state.unit,
          lotTracked: state.lotTracked,
          defaultShelfLifeDays: state.defaultShelfLifeDays,
          isActive: state.isActive,
          ...(changedFields ? { changedFields } : {}),
        },
      },
      session,
    );
  }
}
