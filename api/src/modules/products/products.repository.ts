import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model } from 'mongoose';
import {
  Product,
  ProductCategory,
  ProductDocument,
} from './schemas/product.schema';

export interface ProductFilter {
  category?: ProductCategory;
  search?: string;
  onlyActive?: boolean;
  onlyFeatured?: boolean;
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

  async findAll(filter: ProductFilter = {}): Promise<ProductDocument[]> {
    const query: FilterQuery<ProductDocument> = {};
    if (filter.onlyActive) query.isActive = true;
    if (filter.onlyFeatured) query.isFeatured = true;
    if (filter.category) query.category = filter.category;
    if (filter.search) query.$text = { $search: filter.search };
    return this.model.find(query).sort({ createdAt: -1 }).exec();
  }

  findById(id: string): Promise<ProductDocument | null> {
    return this.model.findById(id).exec();
  }

  findBySlug(slug: string): Promise<ProductDocument | null> {
    return this.model.findOne({ slug }).exec();
  }

  create(data: Partial<Product>): Promise<ProductDocument> {
    return this.model.create(data);
  }

  update(id: string, data: Partial<Product>): Promise<ProductDocument | null> {
    return this.model
      .findByIdAndUpdate(id, data, { new: true, runValidators: true })
      .exec();
  }

  async delete(id: string): Promise<boolean> {
    const res = await this.model.findByIdAndDelete(id).exec();
    return res !== null;
  }

  /**
   * Baixa de estoque ATÔMICA: só debita se ainda houver saldo. Retorna o
   * documento atualizado, ou `null` quando não há estoque suficiente.
   */
  decrementStock(id: string, quantity: number): Promise<ProductDocument | null> {
    return this.model
      .findOneAndUpdate(
        { _id: id, stock: { $gte: quantity } },
        { $inc: { stock: -quantity } },
        { new: true },
      )
      .exec();
  }

  /** Soma `quantity` ao estoque (entrada/ajuste positivo). */
  incrementStock(id: string, quantity: number): Promise<ProductDocument | null> {
    return this.model
      .findByIdAndUpdate(id, { $inc: { stock: quantity } }, { new: true })
      .exec();
  }

  /** Produtos com estoque <= limite de alerta. */
  findLowStock(): Promise<ProductDocument[]> {
    return this.model
      .find({ $expr: { $lte: ['$stock', '$lowStockThreshold'] } })
      .sort({ stock: 1 })
      .exec();
  }
}
