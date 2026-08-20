import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, FilterQuery, Model, Types } from 'mongoose';
import { SAFETY_LIST_LIMIT } from 'src/common/collection-limits';
import { ApiEntity, toApiEntity } from 'src/common/schema.helpers';
import {
  Product,
  ProductCategory,
  ProductDocument,
  VariantProductionPolicy,
} from './schemas/product.schema';

export interface ProductFilter {
  category?: ProductCategory;
  categoryId?: string;
  orderedProductIds?: string[];
  noMatch?: boolean;
  search?: string;
  /** Faixa de preço em centavos (sobre o preço EFETIVO, já com desconto). */
  minPrice?: number;
  maxPrice?: number;
  onlyActive?: boolean;
  onlyFeatured?: boolean;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
}

/**
 * Isola o acesso ao MongoDB (Mongoose) do restante do domínio. O Service
 * depende desta classe, nunca do Model diretamente — facilita testes e mantém
 * a mesma filosofia de Repository Pattern do frontend.
 */
@Injectable()
export class ProductsRepository {
  constructor(
    @InjectModel(Product.name) private readonly model: Model<ProductDocument>,
  ) {}

  /**
   * `includeCost` controla a exposição do custo: storefront público NÃO recebe
   * `cost` (margem é sensível); o painel admin recebe.
   */
  async findAll(
    filter: ProductFilter = {},
    includeCost = false,
  ): Promise<ProductDocument[]> {
    const query = buildProductQuery(filter);
    const q = this.model.find(query);
    if (!filter.orderedProductIds) q.sort({ createdAt: -1 });
    if (!includeCost) q.select('-cost');
    const documents = await q.limit(SAFETY_LIST_LIMIT).exec();
    return filter.orderedProductIds
      ? orderDocuments(documents, filter.orderedProductIds)
      : documents;
  }

  async findAllPaginated(
    filter: ProductFilter = {},
    page = 1,
    limit = 12,
    includeCost = false,
  ): Promise<PaginatedResult<ApiEntity<Product>>> {
    const query = buildProductQuery(filter);

    if (filter.orderedProductIds) {
      const documents = await this.model
        .find(query)
        .select(includeCost ? '' : '-cost')
        .lean()
        .exec();
      const ordered = orderDocuments(documents, filter.orderedProductIds);
      const total = ordered.length;
      return {
        items: ordered
          .slice((page - 1) * limit, page * limit)
          .map(toApiEntity),
        total,
      };
    }

    const [documents, total] = await Promise.all([
      this.model
        .find(query)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .select(includeCost ? '' : '-cost')
        .lean()
        .exec(),
      this.model.countDocuments(query),
    ]);

    return { items: documents.map(toApiEntity), total };
  }

  /** Uso interno (pedidos, updates): inclui `cost`. Nunca exposto direto. */
  findById(
    id: string,
    session?: ClientSession,
  ): Promise<ProductDocument | null> {
    return this.model.findById(id).session(session ?? null).exec();
  }

  /** Leitura pública por slug — sem `cost`. */
  findBySlug(slug: string): Promise<ProductDocument | null> {
    return this.model.findOne({ slug }).select('-cost').exec();
  }

  /**
   * Produtos públicos por lista de IDs (coleção de campanha). Sem `cost`, só
   * ativos, e preservando a ORDEM curada pelo lojista (o Mongo não garante).
   */
  async findManyByIds(ids: string[]): Promise<ProductDocument[]> {
    if (!ids.length) return [];
    const valid = ids.filter((id) => Types.ObjectId.isValid(id));
    const docs = await this.model
      .find({ _id: { $in: valid }, isActive: true })
      .select('-cost')
      .exec();
    const byId = new Map<string, ProductDocument>(
      docs.map((d) => [String(d._id), d]),
    );
    const ordered: ProductDocument[] = [];
    for (const id of ids) {
      const doc = byId.get(id);
      if (doc) ordered.push(doc);
    }
    return ordered;
  }

  async findExistingIds(ids: string[]): Promise<string[]> {
    const valid = ids.filter((id) => Types.ObjectId.isValid(id));
    if (!valid.length) return [];
    const documents = await this.model
      .find({ _id: { $in: valid } })
      .select('_id')
      .lean()
      .exec();
    return documents.map((document) => String(document._id));
  }

  countByCategory(categoryId: string): Promise<number> {
    if (!Types.ObjectId.isValid(categoryId)) return Promise.resolve(0);
    return this.model.countDocuments({
      categoryIds: new Types.ObjectId(categoryId),
    });
  }

  /**
   * Reconciliação de downgrade: mantém ATIVOS os `keep` produtos mais recentes
   * e desativa o excedente (não apaga). Roda no contexto do tenant. Retorna
   * quantos foram desativados.
   */
  async deactivateExcess(keep: number): Promise<number> {
    const active = await this.model
      .find({ isActive: true })
      .sort({ createdAt: -1, _id: -1 })
      .select('_id')
      .lean()
      .exec();
    if (active.length <= keep) return 0;
    const excessIds = active.slice(keep).map((d) => d._id);
    const res = await this.model
      .updateMany({ _id: { $in: excessIds } }, { $set: { isActive: false } })
      .exec();
    return res.modifiedCount ?? excessIds.length;
  }

  async create(
    data: Partial<Product>,
    session?: ClientSession,
  ): Promise<ProductDocument> {
    const [created] = await this.model.create([data], { session });
    return created;
  }

  update(
    id: string,
    data: Partial<Product>,
    session?: ClientSession,
  ): Promise<ProductDocument | null> {
    return this.model
      .findByIdAndUpdate(id, data, {
        new: true,
        runValidators: true,
        session,
      })
      .exec();
  }

  findByVariantSkus(
    skus: string[],
    excludeProductId?: string,
  ): Promise<ProductDocument | null> {
    if (!skus.length) return Promise.resolve(null);
    const query: FilterQuery<ProductDocument> = {
      variants: { $elemMatch: { sku: { $in: skus } } },
    };
    if (excludeProductId) query._id = { $ne: excludeProductId };
    return this.model.findOne(query).select('_id variants.sku').exec();
  }

  /** Resolve o Product proprietário de uma identidade estável de variant. */
  findByVariantId(variantId: string): Promise<ProductDocument | null> {
    return this.model
      .findOne({ 'variants.id': variantId })
      .select('_id variants.$')
      .exec();
  }

  setVariantProductionPolicy(
    variantId: string,
    productionPolicy: VariantProductionPolicy,
    session?: ClientSession,
  ): Promise<ProductDocument | null> {
    return this.model
      .findOneAndUpdate(
        { 'variants.id': variantId },
        { $set: { 'variants.$.productionPolicy': productionPolicy } },
        { new: true, runValidators: true, session },
      )
      .exec();
  }

  async delete(id: string, session?: ClientSession): Promise<boolean> {
    const res = await this.model.findByIdAndDelete(id, { session }).exec();
    return res !== null;
  }

  /**
   * Baixa de estoque ATÔMICA: só debita se ainda houver saldo. Retorna o
   * documento atualizado, ou `null` quando não há estoque suficiente.
   */
  decrementStock(
    id: string,
    quantity: number,
    session?: ClientSession,
  ): Promise<ProductDocument | null> {
    return this.model
      .findOneAndUpdate(
        { _id: id, stock: { $gte: quantity } },
        { $inc: { stock: -quantity } },
        { new: true, session },
      )
      .exec();
  }

  /** Soma `quantity` ao estoque (entrada/ajuste positivo). */
  /**
   * Espelha o saldo em `Product.stock` **sem guarda**.
   *
   * Existe só para o cutover (D-012): quando a projeção passa a mandar, o
   * campo legado vira cópia para os consumidores antigos (vitrine, feeds,
   * PDV) e não pode recusar o ajuste — recusar aqui deixaria o espelho
   * mentindo, e é o saldo projetado que decide a venda.
   */
  mirrorStock(
    id: string,
    delta: number,
    session?: ClientSession,
  ): Promise<ProductDocument | null> {
    return this.model
      .findOneAndUpdate(
        { _id: id },
        { $inc: { stock: delta } },
        { new: true, session },
      )
      .exec();
  }

  incrementStock(
    id: string,
    quantity: number,
    session?: ClientSession,
  ): Promise<ProductDocument | null> {
    return this.model
      .findByIdAndUpdate(
        id,
        { $inc: { stock: quantity } },
        { new: true, session },
      )
      .exec();
  }

  /** Atualiza o custo unitário corrente (última entrada com custo informado). */
  updateCost(id: string, cost: number): Promise<ProductDocument | null> {
    return this.model
      .findByIdAndUpdate(id, { cost }, { new: true })
      .exec();
  }

  /**
   * Produtos com saldo no campo legado — usados para medir a cobertura da
   * projeção antes do cutover (D-012). Só id e nome: é uma contagem.
   */
  findWithLegacyStock(): Promise<ProductDocument[]> {
    return this.model
      .find({ stock: { $gt: 0 } })
      .select('_id name stock')
      .limit(SAFETY_LIST_LIMIT)
      .exec();
  }

  /** Produtos com estoque <= limite de alerta. */
  findLowStock(): Promise<ProductDocument[]> {
    return this.model
      .find({ $expr: { $lte: ['$stock', '$lowStockThreshold'] } })
      .sort({ stock: 1 })
      .limit(SAFETY_LIST_LIMIT)
      .exec();
  }

  /** Quantidade de produtos com estoque baixo (catálogo inteiro). */
  countLowStock(): Promise<number> {
    return this.model
      .countDocuments({ $expr: { $lte: ['$stock', '$lowStockThreshold'] } })
      .exec();
  }

  /** Tamanho do catálogo da loja (limite por plano do SaaS). */
  countAll(): Promise<number> {
    return this.model.countDocuments({}).exec();
  }

  /** Produtos ativos (visíveis na vitrine) — base do checklist de go-live. */
  countActive(): Promise<number> {
    return this.model.countDocuments({ isActive: true }).exec();
  }
}

/**
 * Monta o filtro Mongo compartilhado pela listagem pública e a de gestão.
 *
 * Preço: o campo do documento é `price`, mas o cliente compara o preço que VÊ,
 * que é o efetivo (`discountPrice ?? price`). `$expr` com `$ifNull` filtra pelo
 * efetivo sem precisar materializar o campo — um produto em promoção entra na
 * faixa pelo preço promocional, não pelo cheio.
 */
function buildProductQuery(filter: ProductFilter): FilterQuery<ProductDocument> {
  const query: FilterQuery<ProductDocument> = {};
  if (filter.noMatch) {
    query._id = { $exists: false };
    return query;
  }
  if (filter.onlyActive) query.isActive = true;
  if (filter.onlyFeatured) query.isFeatured = true;
  if (filter.category && filter.categoryId) {
    query.$or = [
      { category: filter.category },
      { categoryIds: new Types.ObjectId(filter.categoryId) },
    ];
  } else if (filter.categoryId) {
    query.categoryIds = new Types.ObjectId(filter.categoryId);
  } else if (filter.category) {
    query.category = filter.category;
  }
  if (filter.orderedProductIds) {
    query._id = {
      $in: filter.orderedProductIds
        .filter((id) => Types.ObjectId.isValid(id))
        .map((id) => new Types.ObjectId(id)),
    };
  }
  if (filter.search) query.$text = { $search: filter.search };

  const { minPrice, maxPrice } = filter;
  if (minPrice != null || maxPrice != null) {
    const effective = { $ifNull: ['$discountPrice', '$price'] };
    const bounds: Record<string, unknown>[] = [];
    if (minPrice != null) bounds.push({ $gte: [effective, minPrice] });
    if (maxPrice != null) bounds.push({ $lte: [effective, maxPrice] });
    query.$expr = bounds.length === 1 ? bounds[0] : { $and: bounds };
  }

  return query;
}

function orderDocuments<T extends { _id: unknown }>(
  documents: T[],
  ids: string[],
): T[] {
  const byId = new Map(documents.map((document) => [String(document._id), document]));
  return ids.flatMap((id) => {
    const document = byId.get(id);
    return document ? [document] : [];
  });
}
