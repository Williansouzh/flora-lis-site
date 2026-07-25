import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { SAFETY_LIST_LIMIT } from 'src/common/collection-limits';
import { Campaign, CampaignDocument } from './schemas/campaign.schema';

@Injectable()
export class CampaignsRepository {
  constructor(
    @InjectModel(Campaign.name)
    private readonly model: Model<CampaignDocument>,
  ) {}

  /** Todas as campanhas da loja (admin) — mais recentes primeiro. */
  findAll(): Promise<CampaignDocument[]> {
    return this.model
      .find()
      .sort({ startsAt: -1, _id: -1 })
      .limit(SAFETY_LIST_LIMIT)
      .exec();
  }

  findById(id: string): Promise<CampaignDocument | null> {
    return this.model.findById(id).exec();
  }

  findBySlug(slug: string): Promise<CampaignDocument | null> {
    return this.model.findOne({ slug }).exec();
  }

  /**
   * Campanhas publicadas cuja janela contém AGORA. Ordena pela que termina
   * antes (a mais urgente vence quando há sobreposição). O virtual `isActiveNow`
   * é a fonte de verdade; a query só pré-filtra pelo banco.
   */
  findActiveCandidates(now = new Date()): Promise<CampaignDocument[]> {
    return this.model
      .find({ published: true, startsAt: { $lte: now }, endsAt: { $gte: now } })
      .sort({ endsAt: 1 })
      .exec();
  }

  create(data: Partial<Campaign>): Promise<CampaignDocument> {
    return this.model.create(data);
  }

  update(id: string, data: Partial<Campaign>): Promise<CampaignDocument | null> {
    return this.model
      .findByIdAndUpdate(id, data, { new: true, runValidators: true })
      .exec();
  }

  async delete(id: string): Promise<boolean> {
    const res = await this.model.findByIdAndDelete(id).exec();
    return res !== null;
  }
}
