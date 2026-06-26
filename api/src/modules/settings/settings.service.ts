import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ConfigService } from '@nestjs/config';
import { Settings, SettingsDocument } from './schemas/settings.schema';
import { UpdateSettingsDto } from './dto/update-settings.dto';

@Injectable()
export class SettingsService {
  private readonly defaultGiftCardPrice: number;

  constructor(
    @InjectModel(Settings.name) private readonly model: Model<SettingsDocument>,
    private readonly config: ConfigService,
  ) {
    this.defaultGiftCardPrice = this.config.get<number>('giftCardPrice') ?? 590;
  }

  /** Retorna as configurações do singleton, criando-o se ainda não existir. */
  async getSettings(): Promise<SettingsDocument> {
    return this.model.findOneAndUpdate(
      {},
      { $setOnInsert: { giftCardPrice: this.defaultGiftCardPrice } },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
  }

  async getGiftCardPrice(): Promise<number> {
    const settings = await this.getSettings();
    return settings.giftCardPrice;
  }

  async update(dto: UpdateSettingsDto): Promise<SettingsDocument> {
    return this.model.findOneAndUpdate(
      {},
      { $set: { giftCardPrice: dto.giftCardPrice } },
      { upsert: true, new: true },
    );
  }
}
