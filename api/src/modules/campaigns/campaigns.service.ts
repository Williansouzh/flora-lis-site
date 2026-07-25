import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { slugify } from 'src/common/slugify';
import { ProductsRepository } from '../products/products.repository';
import { CreateCampaignDto } from './dto/create-campaign.dto';
import { UpdateCampaignDto } from './dto/update-campaign.dto';
import { Campaign, CampaignDocument } from './schemas/campaign.schema';
import { CampaignsRepository } from './campaigns.repository';

@Injectable()
export class CampaignsService {
  constructor(
    private readonly repo: CampaignsRepository,
    private readonly products: ProductsRepository,
  ) {}

  findAll(): Promise<CampaignDocument[]> {
    return this.repo.findAll();
  }

  async findByIdOrFail(id: string): Promise<CampaignDocument> {
    const campaign = await this.repo.findById(id);
    if (!campaign) throw new NotFoundException('Campanha não encontrada.');
    return campaign;
  }

  async create(dto: CreateCampaignDto): Promise<CampaignDocument> {
    const slug = dto.slug?.trim() ? dto.slug : slugify(dto.name);
    this.assertDates(dto.startsAt, dto.endsAt);
    try {
      return await this.repo.create(this.toModel(dto, slug));
    } catch (err) {
      if ((err as { code?: number }).code === 11000) {
        throw new ConflictException('Já existe uma campanha com este endereço.');
      }
      throw err;
    }
  }

  async update(id: string, dto: UpdateCampaignDto): Promise<CampaignDocument> {
    const current = await this.findByIdOrFail(id);
    const startsAt = dto.startsAt ?? current.startsAt.toISOString();
    const endsAt = dto.endsAt ?? current.endsAt.toISOString();
    this.assertDates(startsAt, endsAt);

    const slug = dto.slug?.trim()
      ? dto.slug
      : dto.name
        ? slugify(dto.name)
        : current.slug;

    try {
      const updated = await this.repo.update(id, {
        ...this.toModel(dto, slug),
      });
      if (!updated) throw new NotFoundException('Campanha não encontrada.');
      return updated;
    } catch (err) {
      if ((err as { code?: number }).code === 11000) {
        throw new ConflictException('Já existe uma campanha com este endereço.');
      }
      throw err;
    }
  }

  async remove(id: string): Promise<void> {
    const ok = await this.repo.delete(id);
    if (!ok) throw new NotFoundException('Campanha não encontrada.');
  }

  /**
   * Campanha que está vestindo a vitrine AGORA (ou null), já com os produtos
   * curados resolvidos. Quando há sobreposição, a que termina antes vence.
   */
  async getActive(): Promise<{
    campaign: CampaignDocument;
    products: unknown[];
  } | null> {
    const candidates = await this.repo.findActiveCandidates();
    const active = candidates.find((c) => c.isActiveNow);
    if (!active) return null;
    const products = await this.products.findManyByIds(active.productIds ?? []);
    return { campaign: active, products };
  }

  /** Landing pública `/campanha/{slug}` — só resolve se publicada e na janela. */
  async getPublicBySlug(slug: string): Promise<{
    campaign: CampaignDocument;
    products: unknown[];
  }> {
    const campaign = await this.repo.findBySlug(slug);
    if (!campaign || !campaign.isActiveNow) {
      throw new NotFoundException('Campanha não encontrada.');
    }
    const products = await this.products.findManyByIds(campaign.productIds ?? []);
    return { campaign, products };
  }

  private assertDates(startsAt: string, endsAt: string): void {
    if (new Date(endsAt).getTime() <= new Date(startsAt).getTime()) {
      throw new BadRequestException('A data de término deve ser após o início.');
    }
  }

  /** Normaliza o DTO para o documento (datas → Date, defaults de string). */
  private toModel(
    dto: CreateCampaignDto | UpdateCampaignDto,
    slug: string,
  ): Partial<Campaign> {
    const model: Partial<Campaign> = { slug };
    if (dto.name !== undefined) model.name = dto.name;
    if (dto.published !== undefined) model.published = dto.published;
    if (dto.startsAt !== undefined) model.startsAt = new Date(dto.startsAt);
    if (dto.endsAt !== undefined) model.endsAt = new Date(dto.endsAt);
    if (dto.heroTitle !== undefined) model.heroTitle = dto.heroTitle;
    if (dto.heroSubtitle !== undefined) model.heroSubtitle = dto.heroSubtitle;
    if (dto.heroImage !== undefined) model.heroImage = dto.heroImage;
    if (dto.ctaLabel !== undefined) model.ctaLabel = dto.ctaLabel;
    if (dto.ctaHref !== undefined) model.ctaHref = dto.ctaHref;
    if (dto.accentColor !== undefined) model.accentColor = dto.accentColor;
    if (dto.announcementText !== undefined) {
      model.announcementText = dto.announcementText;
    }
    if (dto.showCountdown !== undefined) model.showCountdown = dto.showCountdown;
    if (dto.collectionTitle !== undefined) {
      model.collectionTitle = dto.collectionTitle;
    }
    if (dto.productIds !== undefined) model.productIds = dto.productIds;
    return model;
  }
}
