import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { slugify } from 'src/common/slugify';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { QueryProductDto } from './dto/query-product.dto';
import { ProductDocument } from './schemas/product.schema';
import { ProductFilter, ProductsRepository } from './products.repository';

@Injectable()
export class ProductsService {
  constructor(private readonly repo: ProductsRepository) {}

  async findAll(query: QueryProductDto): Promise<ProductDocument[]> {
    const filter: ProductFilter = {
      category: query.category,
      search: query.search,
      onlyActive: query.onlyActive === 'true',
      onlyFeatured: query.onlyFeatured === 'true',
    };
    return this.repo.findAll(filter);
  }

  async findAllPaginated(query: QueryProductDto): Promise<{
    products: ProductDocument[];
    total: number;
    page: number;
    limit: number;
    pages: number;
  }> {
    const filter: ProductFilter = {
      category: query.category,
      search: query.search,
      onlyActive: query.onlyActive === 'true',
      onlyFeatured: query.onlyFeatured === 'true',
    };
    const page = query.page ?? 1;
    const limit = query.limit ?? 12;
    const { items, total } = await this.repo.findAllPaginated(filter, page, limit);
    return {
      products: items,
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
    products: ProductDocument[];
    total: number;
    page: number;
    limit: number;
    pages: number;
  }> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const { items, total } = await this.repo.findAllPaginated(
      { search: query.search },
      page,
      limit,
      true,
    );
    return { products: items, total, page, limit, pages: Math.ceil(total / limit) };
  }

  async findBySlug(slug: string): Promise<ProductDocument> {
    const product = await this.repo.findBySlug(slug);
    if (!product) throw new NotFoundException('Produto não encontrado.');
    return product;
  }

  async create(dto: CreateProductDto): Promise<ProductDocument> {
    this.assertDiscount(dto.price, dto.discountPrice);
    const slug = dto.slug?.trim() ? dto.slug : slugify(dto.name);
    await this.assertSlugAvailable(slug);
    return this.repo.create({ ...dto, slug, discountPrice: dto.discountPrice ?? null });
  }

  async update(id: string, dto: UpdateProductDto): Promise<ProductDocument> {
    const current = await this.repo.findById(id);
    if (!current) throw new NotFoundException('Produto não encontrado.');

    const price = dto.price ?? current.price;
    const discountPrice =
      dto.discountPrice !== undefined ? dto.discountPrice : current.discountPrice;
    this.assertDiscount(price, discountPrice);

    const slug = dto.slug?.trim()
      ? dto.slug
      : dto.name
        ? slugify(dto.name)
        : current.slug;
    if (slug !== current.slug) await this.assertSlugAvailable(slug);

    const updated = await this.repo.update(id, { ...dto, slug });
    if (!updated) throw new NotFoundException('Produto não encontrado.');
    return updated;
  }

  async remove(id: string): Promise<void> {
    const ok = await this.repo.delete(id);
    if (!ok) throw new NotFoundException('Produto não encontrado.');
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
}
