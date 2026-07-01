import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ConfigService } from '@nestjs/config';
import { Settings, SettingsDocument, type PaymentGateway } from './schemas/settings.schema';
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

  /** Versão pública das configurações — exclui dados sensíveis (token MP). */
  async getPublicSettings(): Promise<Omit<SettingsDocument, 'mercadoPagoAccessToken'> & { mercadoPagoAccessToken?: never }> {
    const s = await this.getSettings();
    const obj = s.toJSON() as Record<string, unknown>;
    delete obj['mercadoPagoAccessToken'];
    return obj as ReturnType<typeof this.getPublicSettings> extends Promise<infer T> ? T : never;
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

  async getPaymentGateway(): Promise<PaymentGateway> {
    const settings = await this.getSettings();
    return settings.paymentGateway ?? 'none';
  }

  async getMercadoPagoAccessToken(): Promise<string> {
    const settings = await this.getSettings();
    return settings.mercadoPagoAccessToken ?? '';
  }

  async getWhatsappNumber(): Promise<string> {
    const settings = await this.getSettings();
    return settings.whatsappNumber ?? '';
  }

  async getDeliveryTimeCutoffHour(): Promise<number> {
    const settings = await this.getSettings();
    return settings.deliveryTimeCutoffHour ?? 16;
  }

  async update(dto: UpdateSettingsDto): Promise<SettingsDocument> {
    const patch: Partial<Settings> = { giftCardPrice: dto.giftCardPrice };
    if (dto.deliveryFee !== undefined) patch.deliveryFee = dto.deliveryFee;
    if (dto.alertEmails !== undefined) patch.alertEmails = dto.alertEmails;
    if (dto.paymentGateway !== undefined) patch.paymentGateway = dto.paymentGateway;
    if (dto.mercadoPagoAccessToken !== undefined) patch.mercadoPagoAccessToken = dto.mercadoPagoAccessToken;
    if (dto.whatsappNumber !== undefined) patch.whatsappNumber = dto.whatsappNumber;
    if (dto.deliveryTimeCutoffHour !== undefined) patch.deliveryTimeCutoffHour = dto.deliveryTimeCutoffHour;

    return this.model.findOneAndUpdate(
      {},
      { $set: patch },
      { upsert: true, new: true },
    );
  }
}
