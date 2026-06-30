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

  async getDeliveryFee(): Promise<number> {
    const settings = await this.getSettings();
    return settings.deliveryFee ?? 0;
  }

  async getAlertEmails(): Promise<string[]> {
    const settings = await this.getSettings();
    return (settings.alertEmails ?? '')
      .split(',')
      .map((e) => e.trim())
      .filter(Boolean);
  }

  async update(dto: UpdateSettingsDto): Promise<SettingsDocument> {
    const patch: Partial<{ giftCardPrice: number; deliveryFee: number; alertEmails: string }> = {
      giftCardPrice: dto.giftCardPrice,
    };
    if (dto.deliveryFee !== undefined) patch.deliveryFee = dto.deliveryFee;
    if (dto.alertEmails !== undefined) patch.alertEmails = dto.alertEmails;

    return this.model.findOneAndUpdate(
      {},
      { $set: patch },
      { upsert: true, new: true },
    );
  }
}
