import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ConfigService } from '@nestjs/config';
import { currentTenant } from 'src/common/tenant-context';
import { TenantsService } from '../tenants/tenants.service';
import {
  Settings,
  SettingsDocument,
  type PaymentGateway,
} from './schemas/settings.schema';
import type { AuthenticatedUser } from 'src/common/roles';
import { AuditService } from '../audit/audit.service';
import { UpdateSettingsDto } from './dto/update-settings.dto';

/** Campos que nunca saem em resposta pública nem no retorno do PUT. */
export const PRIVATE_SETTINGS_FIELDS = [
  'mercadoPagoAccessToken',
  'alertEmails',
] as const;

export type PublicSettings = Omit<
  SettingsDocument,
  (typeof PRIVATE_SETTINGS_FIELDS)[number]
>;

@Injectable()
export class SettingsService {
  private readonly defaultGiftCardPrice: number;

  constructor(
    @InjectModel(Settings.name) private readonly model: Model<SettingsDocument>,
    private readonly config: ConfigService,
    private readonly tenants: TenantsService,
    private readonly audit: AuditService,
  ) {
    this.defaultGiftCardPrice = this.config.get<number>('giftCardPrice') ?? 590;
  }

  /**
   * Retorna as configurações do singleton da loja, criando-o na primeira vez.
   * Leitura pura no caso comum (documento já existe) — antes era um
   * `findOneAndUpdate` com upsert, que escrevia no banco a cada leitura (e o
   * storefront lê settings em todo render). O índice único `{ tenantId }`
   * protege contra corrida na criação inicial.
   */
  async getSettings(): Promise<SettingsDocument> {
    const existing = await this.model.findOne({});
    if (existing) return existing;

    try {
      return await this.model.create({ giftCardPrice: this.defaultGiftCardPrice });
    } catch (err) {
      if ((err as { code?: number }).code === 11000) {
        // Outra request criou o singleton no meio-tempo — relê.
        const created = await this.model.findOne({});
        if (created) return created;
      }
      throw err;
    }
  }

  /**
   * Versão pública das configurações. `pixKey`/`pixReceiverName` SÃO públicos
   * de propósito — a página de sucesso mostra a chave para o cliente pagar.
   * Já `mercadoPagoAccessToken` (credencial) e `alertEmails` (emails internos
   * dos admins da loja, alvo de spam/phishing) nunca saem daqui.
   */
  async getPublicSettings(): Promise<PublicSettings> {
    const s = await this.getSettings();
    const obj = s.toJSON() as Record<string, unknown>;
    for (const field of PRIVATE_SETTINGS_FIELDS) delete obj[field];
    return obj as PublicSettings;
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

  async update(
    dto: UpdateSettingsDto,
    actor?: AuthenticatedUser,
    ip?: string,
  ): Promise<SettingsDocument> {
    // Gateway de pagamento é recurso do plano Profissional.
    if (dto.paymentGateway && dto.paymentGateway !== 'none') {
      const tenant = currentTenant();
      const limits = this.tenants.limitsFor(tenant?.plan ?? 'free');
      if (!limits.allowPaymentGateway) {
        throw new ForbiddenException(
          'Receber via gateway de pagamento é exclusivo do plano Profissional.',
        );
      }
    }

    const patch: Record<string, unknown> = {};
    if (dto.giftCardPrice !== undefined) patch.giftCardPrice = dto.giftCardPrice;
    if (dto.deliveryFee !== undefined) patch.deliveryFee = dto.deliveryFee;
    if (dto.alertEmails !== undefined) patch.alertEmails = dto.alertEmails;
    if (dto.paymentGateway !== undefined) patch.paymentGateway = dto.paymentGateway;
    if (dto.mercadoPagoAccessToken !== undefined) patch.mercadoPagoAccessToken = dto.mercadoPagoAccessToken;
    if (dto.pixKey !== undefined) patch.pixKey = dto.pixKey.trim();
    if (dto.pixReceiverName !== undefined) patch.pixReceiverName = dto.pixReceiverName.trim();
    if (dto.pixCity !== undefined) patch.pixCity = dto.pixCity.trim();
    if (dto.whatsappNumber !== undefined) patch.whatsappNumber = dto.whatsappNumber;
    if (dto.deliveryTimeCutoffHour !== undefined) patch.deliveryTimeCutoffHour = dto.deliveryTimeCutoffHour;
    if (dto.dailyPickProductId !== undefined) patch.dailyPickProductId = dto.dailyPickProductId.trim();

    // Tema: merge por campo (dot notation) — atualizar só a cor primária não
    // apaga o restante da identidade visual.
    if (dto.theme) {
      for (const [key, value] of Object.entries(dto.theme)) {
        if (value !== undefined) patch[`theme.${key}`] = value;
      }
    }

    if (dto.homeSections !== undefined) {
      this.assertValidHomeSections(dto.homeSections.map((s) => s.key));
      patch.homeSections = dto.homeSections;
    }

    const updated = await this.model.findOneAndUpdate(
      {},
      { $set: patch },
      { upsert: true, new: true },
    );

    /*
     * Auditoria. Chave Pix e token do gateway ganham ação PRÓPRIA: são os dois
     * campos que redirecionam dinheiro, e é a primeira pergunta quando algo dá
     * errado ("quem trocou a chave?"). Registramos QUE mudou, nunca o valor —
     * o log não pode virar um segundo lugar de onde vazar credencial.
     */
    const changed = Object.keys(patch);
    const touchedPix = changed.some((k) => k.startsWith('pix'));
    const touchedGateway = changed.some(
      (k) => k === 'paymentGateway' || k === 'mercadoPagoAccessToken',
    );

    await this.audit.record({
      action: touchedPix
        ? 'settings.pix_changed'
        : touchedGateway
          ? 'settings.gateway_changed'
          : 'settings.updated',
      actor,
      ip,
      entity: 'settings',
      changedFields: changed,
      summary: touchedPix
        ? 'Dados de recebimento via Pix alterados'
        : touchedGateway
          ? 'Gateway de pagamento alterado'
          : `Configurações alteradas (${changed.length} campo(s))`,
    });

    return updated;
  }

  /**
   * A lista define ordem e visibilidade; nenhuma seção pode repetir. Um
   * subconjunto é aceito de propósito: quando a plataforma lança uma seção
   * nova, o painel de uma aba aberta antes ainda envia a lista antiga — exigir
   * a lista completa transformaria cada lançamento num erro de validação para
   * o lojista. O que falta é completado na leitura (`mergeHomeSections`).
   */
  private assertValidHomeSections(keys: string[]): void {
    if (new Set(keys).size !== keys.length) {
      throw new BadRequestException(
        'homeSections não pode repetir a mesma seção.',
      );
    }
  }
}
