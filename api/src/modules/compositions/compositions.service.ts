import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { ClientSession, Types } from 'mongoose';
import { TransactionRunner } from 'src/common/transaction.runner';
import { InventoryItemsRepository } from '../inventory/inventory-items.repository';
import { OutboxRepository } from '../outbox/outbox.repository';
import { ProductsRepository } from '../products/products.repository';
import {
  CreateCompositionDto,
  QueryCompositionDto,
  RecipeLineDto,
  UpdateCompositionDto,
} from './dto/composition.dto';
import { CompositionsRepository } from './compositions.repository';
import { CompositionTemplateDocument } from './schemas/composition-template.schema';
import {
  CompositionVersionDocument,
  RecipeLine,
} from './schemas/composition-version.schema';

type CompositionEventType =
  | 'composition.created'
  | 'composition.version.published'
  | 'composition.archived';

@Injectable()
export class CompositionsService {
  constructor(
    private readonly compositions: CompositionsRepository,
    private readonly inventoryItems: InventoryItemsRepository,
    private readonly products: ProductsRepository,
    private readonly tx: TransactionRunner,
    private readonly outbox: OutboxRepository,
  ) {}

  async findAll(query: QueryCompositionDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const { items, total } = await this.compositions.findAllPaginated(
      page,
      limit,
    );
    return {
      compositions: items,
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    };
  }

  async findById(id: string) {
    const template = await this.requireTemplate(id);
    return this.view(template);
  }

  async findPublishedByVariant(variantId: string) {
    const template =
      await this.compositions.findTemplateByVariantId(variantId);
    if (!template || template.status !== 'active') {
      throw new NotFoundException('Composição ativa não encontrada.');
    }
    const version = await this.compositions.findVersionById(
      template.publishedVersionId,
    );
    if (!version || version.state !== 'published') {
      throw new NotFoundException('A composição ainda não foi publicada.');
    }
    return { composition: template, publishedVersion: version };
  }

  async create(dto: CreateCompositionDto) {
    const product = await this.products.findByVariantId(dto.variantId);
    const variant = product?.variants.find((entry) => entry.id === dto.variantId);
    if (!product || !variant) {
      throw new NotFoundException('Variação não encontrada.');
    }
    if (!variant.isActive) {
      throw new BadRequestException(
        'Não é possível criar composição para uma variação desativada.',
      );
    }
    if (await this.compositions.findTemplateByVariantId(dto.variantId)) {
      throw new ConflictException('A variação já possui uma composição.');
    }
    const lines = await this.validatedLines(dto.lines);

    const result = await this.tx.run(async (session) => {
      const template = await this.compositions.createTemplate(
        {
          productId: new Types.ObjectId(product.id),
          variantId: dto.variantId,
        },
        session,
      );
      const draft = await this.compositions.createVersion(
        {
          templateId: template._id,
          version: 1,
          state: 'draft',
          lines,
          publishedAt: null,
        },
        session,
      );
      const updated = await this.compositions.setInitialDraft(
        template.id,
        draft.id,
        session,
      );
      if (!updated) throw new Error('Composição criada sem draft associado.');
      await this.enqueue(
        'composition.created',
        updated,
        { draftVersionId: draft.id, draftVersion: draft.version },
        session,
      );
      return { composition: updated, draftVersion: draft };
    });
    return result;
  }

  async update(id: string, dto: UpdateCompositionDto) {
    if (dto.archive && dto.lines) {
      throw new BadRequestException(
        'Arquivamento e edição de linhas devem ser operações separadas.',
      );
    }
    if (dto.archive) return this.archive(id, dto.expectedRevision);
    if (!dto.lines) {
      throw new BadRequestException('Informe as linhas que serão atualizadas.');
    }

    const template = await this.requireActiveTemplate(id);
    const lines = await this.validatedLines(dto.lines);
    return this.tx.run(async (session) => {
      const claimed = await this.compositions.claimRevision(
        id,
        dto.expectedRevision,
        session,
      );
      if (!claimed) this.revisionConflict();
      const draft = await this.compositions.replaceDraftLines(
        template.draftVersionId!,
        lines,
        session,
      );
      if (!draft) {
        throw new ConflictException('A versão publicada não pode ser editada.');
      }
      return { composition: claimed, draftVersion: draft };
    });
  }

  async publish(id: string, expectedRevision: number) {
    const template = await this.requireActiveTemplate(id);
    const draft = await this.requireDraft(template);
    if (!draft.lines.length) {
      throw new BadRequestException('Uma composição vazia não pode ser publicada.');
    }
    const product = await this.products.findByVariantId(template.variantId);
    const variant = product?.variants.find(
      (entry) => entry.id === template.variantId,
    );
    if (!product || !variant) {
      throw new NotFoundException('Variação não encontrada.');
    }
    if (!variant.isActive) {
      throw new BadRequestException(
        'Não é possível publicar composição de uma variação desativada.',
      );
    }
    // O material pode ter sido alterado/desativado desde a última edição.
    await this.validatedLines(
      draft.lines.map((line) => ({
        inventoryItemId: String(line.inventoryItemId),
        quantity: line.quantity,
        unit: line.unit,
        expectedWastePercent: line.expectedWastePercent,
        required: line.required,
        flexibleGroup: line.flexibleGroup,
      })),
    );

    return this.tx.run(async (session) => {
      const claimed = await this.compositions.claimRevision(
        id,
        expectedRevision,
        session,
      );
      if (!claimed) this.revisionConflict();

      const publishedAt = new Date();
      const published = await this.compositions.publishDraft(
        draft.id,
        publishedAt,
        session,
      );
      if (!published) {
        throw new ConflictException('A versão já foi publicada.');
      }
      const nextDraft = await this.compositions.createVersion(
        {
          templateId: template._id,
          version: published.version + 1,
          state: 'draft',
          lines: this.copyLines(published),
          publishedAt: null,
        },
        session,
      );
      const advanced = await this.compositions.advanceVersions(
        id,
        published.id,
        nextDraft.id,
        session,
      );
      if (!advanced) throw new Error('Composição publicada sem avanço de versão.');
      const updatedProduct = await this.products.setVariantProductionPolicy(
        advanced.variantId,
        'composition',
        session,
      );
      if (!updatedProduct) throw new NotFoundException('Variação não encontrada.');
      await this.enqueue(
        'composition.version.published',
        advanced,
        {
          publishedVersionId: published.id,
          publishedVersion: published.version,
          nextDraftVersionId: nextDraft.id,
          nextDraftVersion: nextDraft.version,
        },
        session,
      );
      return {
        composition: advanced,
        publishedVersion: published,
        draftVersion: nextDraft,
      };
    });
  }

  private async archive(id: string, expectedRevision: number) {
    const template = await this.requireActiveTemplate(id);
    return this.tx.run(async (session) => {
      const claimed = await this.compositions.claimRevision(
        id,
        expectedRevision,
        session,
      );
      if (!claimed) this.revisionConflict();
      const archived = await this.compositions.archive(id, session);
      if (!archived) throw new NotFoundException('Composição não encontrada.');
      const product = await this.products.setVariantProductionPolicy(
        template.variantId,
        'finished_good',
        session,
      );
      if (!product) throw new NotFoundException('Variação não encontrada.');
      await this.enqueue('composition.archived', archived, {}, session);
      return { composition: archived };
    });
  }

  private async view(template: CompositionTemplateDocument) {
    const [draftVersion, publishedVersion] = await Promise.all([
      this.compositions.findVersionById(template.draftVersionId),
      this.compositions.findVersionById(template.publishedVersionId),
    ]);
    return { composition: template, draftVersion, publishedVersion };
  }

  private async requireTemplate(id: string) {
    const template = await this.compositions.findTemplateById(id);
    if (!template) throw new NotFoundException('Composição não encontrada.');
    return template;
  }

  private async requireActiveTemplate(id: string) {
    const template = await this.requireTemplate(id);
    if (template.status !== 'active') {
      throw new BadRequestException('A composição está arquivada.');
    }
    return template;
  }

  private async requireDraft(template: CompositionTemplateDocument) {
    const draft = await this.compositions.findVersionById(
      template.draftVersionId,
    );
    if (!draft || draft.state !== 'draft') {
      throw new ConflictException('A composição não possui draft editável.');
    }
    return draft;
  }

  private async validatedLines(input: RecipeLineDto[]): Promise<RecipeLine[]> {
    const lines = input.map((line) => ({
      inventoryItemId: new Types.ObjectId(line.inventoryItemId),
      quantity: line.quantity,
      unit: line.unit,
      expectedWastePercent: line.expectedWastePercent ?? 0,
      required: line.required ?? true,
      flexibleGroup: line.flexibleGroup?.trim() || null,
    }));
    const ids = lines.map((line) => String(line.inventoryItemId));
    const items = await this.inventoryItems.findManyByIds(ids);
    const byId = new Map(items.map((item) => [item.id, item]));
    for (const line of lines) {
      const item = byId.get(String(line.inventoryItemId));
      if (!item) {
        throw new BadRequestException(
          'A receita referencia item inexistente ou de outra loja.',
        );
      }
      if (!item.isActive) {
        throw new BadRequestException(
          `O item de inventário "${item.name}" está desativado.`,
        );
      }
      // A 003 não modela submontagens: essa fronteira torna ciclos impossíveis.
      if (item.type !== 'material') {
        throw new BadRequestException(
          'Receitas aceitam somente materiais; composições aninhadas não são suportadas.',
        );
      }
      if (item.unit !== line.unit) {
        throw new BadRequestException(
          `A unidade de "${item.name}" deve ser ${item.unit}; conversão implícita não é permitida.`,
        );
      }
    }
    return lines;
  }

  private copyLines(version: CompositionVersionDocument): RecipeLine[] {
    return version.lines.map((line) => ({
      inventoryItemId: new Types.ObjectId(String(line.inventoryItemId)),
      quantity: line.quantity,
      unit: line.unit,
      expectedWastePercent: line.expectedWastePercent,
      required: line.required,
      flexibleGroup: line.flexibleGroup ?? null,
    }));
  }

  private enqueue(
    type: CompositionEventType,
    template: CompositionTemplateDocument,
    payload: Record<string, unknown>,
    session?: ClientSession,
  ): Promise<unknown> {
    return this.outbox.enqueue(
      {
        type,
        aggregateId: template.id,
        deduplicationKey: `${type}:${template.id}:${randomUUID()}`,
        payload: {
          compositionId: template.id,
          productId: String(template.productId),
          variantId: template.variantId,
          revision: template.revision,
          status: template.status,
          ...payload,
        },
      },
      session,
    );
  }

  private revisionConflict(): never {
    throw new ConflictException(
      'A composição foi alterada por outra operação. Recarregue e tente novamente.',
    );
  }
}
