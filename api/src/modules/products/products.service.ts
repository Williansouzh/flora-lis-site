import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { slugify } from 'src/common/slugify';
import { currentTenant } from 'src/common/tenant-context';
import { ApiEntity } from 'src/common/schema.helpers';
import { TenantsService } from '../tenants/tenants.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { QueryProductDto } from './dto/query-product.dto';
import { Product, ProductDocument } from './schemas/product.schema';
import { ProductFilter, ProductsRepository } from './products.repository';

@Injectable()
export class ProductsService {
  constructor(
    private readonly repo: ProductsRepository,
    private readonly tenants: TenantsService,
  ) {}

  async findAll(query: QueryProductDto): Promise<ProductDocument[]> {
    const filter: ProductFilter = {
      category: query.category,
      search: query.search,
      onlyActive: query.onlyActive === 'true',
      onlyFeatured: query.onlyFeatured === 'true',
      minPrice: query.minPrice,
      maxPrice: query.maxPrice,
    };
    return this.repo.findAll(filter);
  }

  async findAllPaginated(query: QueryProductDto): Promise<{
    products: ApiEntity<Product>[];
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
      minPrice: query.minPrice,
      maxPrice: query.maxPrice,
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
    products: ApiEntity<Product>[];
    total: number;
    page: number;
    limit: number;
    pages: number;
  }> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const { items, total } = await this.repo.findAllPaginated(
      {
        category: query.category,
        search: query.search,
        onlyActive: query.onlyActive === 'true',
      },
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
    await this.assertPlanAllowsNewProduct();
    this.assertDiscount(dto.price, dto.discountPrice);
    this.assertUniqueVariantLabels(dto.variants);
    this.assertImagesWithinPlan(dto.images);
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
    this.assertUniqueVariantLabels(dto.variants);
    this.assertImagesWithinPlan(dto.images);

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

  /** Labels de variação não podem repetir dentro do mesmo produto. */
  private assertUniqueVariantLabels(
    variants?: { label: string }[],
  ): void {
    if (!variants?.length) return;
    const labels = variants.map((v) => v.label.trim().toLowerCase());
    if (new Set(labels).size !== labels.length) {
      throw new BadRequestException('As variações não podem ter nomes repetidos.');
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
