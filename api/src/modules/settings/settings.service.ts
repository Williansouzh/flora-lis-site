import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ConfigService } from '@nestjs/config';
import { currentTenant, requireTenantId } from 'src/common/tenant-context';
import {
  SecretDecryptionError,
  SecretEncryptionService,
} from 'src/common/security/secret-encryption.service';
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
  'mercadoPagoOfflineFallbackEnabled',
] as const;

export type PublicSettings = Omit<
  SettingsDocument,
  (typeof PRIVATE_SETTINGS_FIELDS)[number]
>;

@Injectable()
export class SettingsService {
  private readonly logger = new Logger(SettingsService.name);
  private readonly defaultGiftCardPrice: number;

  constructor(
    @InjectModel(Settings.name) private readonly model: Model<SettingsDocument>,
    private readonly config: ConfigService,
    private readonly tenants: TenantsService,
    private readonly audit: AuditService,
    private readonly encryption: SecretEncryptionService,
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

  /** Shape administrativo: indica presença da credencial sem jamais devolvê-la. */
  async getAdminSettings(): Promise<Record<string, unknown>> {
    const settings = await this.getSettings();
    const obj = settings.toJSON() as Record<string, unknown>;
    const configured = Boolean(settings.mercadoPagoAccessToken);
    delete obj['mercadoPagoAccessToken'];
    return {
      ...obj,
      mercadoPagoAccessTokenConfigured: configured,
    };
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
    return this.decryptMercadoPagoToken(settings);
  }

  /**
   * Leitura única usada pelo checkout. O documento permanece com ciphertext;
   * somente o token separado existe em memória pelo tempo da chamada externa.
   */
  async getCheckoutSettings(): Promise<{
    settings: SettingsDocument;
    mercadoPagoAccessToken: string;
  }> {
    const settings = await this.getSettings();
    return {
      settings,
      mercadoPagoAccessToken:
        settings.paymentGateway === 'mercadopago'
          ? await this.decryptMercadoPagoToken(settings)
          : '',
    };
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
    if (dto.giftCardTemplates !== undefined) {
      this.assertValidGiftCardTemplates(dto.giftCardTemplates.map((t) => t.id));
      // A área de texto nunca passa da borda do verso.
      patch.giftCardTemplates = dto.giftCardTemplates.map((template) => ({
        ...template,
        inkColor: template.inkColor.toLowerCase(),
        textBox: {
          ...template.textBox,
          w: Math.min(template.textBox.w, 100 - template.textBox.x),
          h: Math.min(template.textBox.h, 100 - template.textBox.y),
        },
      }));
    }
    if (dto.deliveryFee !== undefined) patch.deliveryFee = dto.deliveryFee;
    if (dto.alertEmails !== undefined) patch.alertEmails = dto.alertEmails;
    if (dto.paymentGateway !== undefined) patch.paymentGateway = dto.paymentGateway;
    if (dto.mercadoPagoOfflineFallbackEnabled !== undefined) {
      const current = await this.getSettings();
      const effectivePixKey = dto.pixKey ?? current.pixKey;
      if (dto.mercadoPagoOfflineFallbackEnabled && !effectivePixKey.trim()) {
        throw new BadRequestException(
          'Configure a chave Pix antes de habilitar o fallback offline.',
        );
      }
      patch.mercadoPagoOfflineFallbackEnabled =
        dto.mercadoPagoOfflineFallbackEnabled;
    }
    if (dto.checkoutStrictWorkflow !== undefined) {
      patch.checkoutStrictWorkflow = dto.checkoutStrictWorkflow;
    }
    if (dto.assemblyQueueEnabled !== undefined) {
      patch.assemblyQueueEnabled = dto.assemblyQueueEnabled;
    }
    if (dto.bouquetApprovalEnabled !== undefined) {
      patch.bouquetApprovalEnabled = dto.bouquetApprovalEnabled;
    }
    if (dto.bouquetApprovalWindowMinutes !== undefined) {
      patch.bouquetApprovalWindowMinutes = dto.bouquetApprovalWindowMinutes;
    }
    if (dto.bouquetApprovalOnTimeout !== undefined) {
      patch.bouquetApprovalOnTimeout = dto.bouquetApprovalOnTimeout;
    }
    if (dto.mercadoPagoAccessToken !== undefined) {
      const token = dto.mercadoPagoAccessToken.trim();
      patch.mercadoPagoAccessToken = token
        ? this.encryption.encrypt(token, this.gatewaySecretContext())
        : '';
    }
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

    if (dto.savedThemes !== undefined) patch.savedThemes = dto.savedThemes;

    /*
     * Campos extras e textos de comunicação vão SUBSTITUÍDOS (a lista inteira),
     * como `homeSections`. Merge por chave deixaria a loja sem como DESLIGAR um
     * campo: a ausência dele no payload seria indistinguível de "não mexi".
     */
    if (dto.orderFields !== undefined) patch.orderFields = dto.orderFields;
    if (dto.inventorySourceOfTruth !== undefined) {
      patch.inventorySourceOfTruth = dto.inventorySourceOfTruth;
    }
    if (dto.messageTemplates !== undefined) {
      patch.messageTemplates = dto.messageTemplates;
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
      (k) =>
        k === 'paymentGateway' ||
        k === 'mercadoPagoAccessToken' ||
        k === 'mercadoPagoOfflineFallbackEnabled',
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

  private async decryptMercadoPagoToken(
    settings: SettingsDocument,
  ): Promise<string> {
    const stored = settings.mercadoPagoAccessToken ?? '';
    if (!stored) return '';

    try {
      const decrypted = this.encryption.decrypt(
        stored,
        this.gatewaySecretContext(),
      );

      // Compatibilidade sem janela de downtime: plaintext legado e valores
      // cifrados com a chave anterior são recifrados na primeira utilização.
      if (!decrypted.encrypted || !decrypted.usesCurrentKey) {
        const encrypted = this.encryption.encrypt(
          decrypted.plaintext,
          this.gatewaySecretContext(),
        );
        await this.model
          .updateOne(
            { _id: settings._id, mercadoPagoAccessToken: stored },
            { $set: { mercadoPagoAccessToken: encrypted } },
          )
          .exec();
      }

      return decrypted.plaintext;
    } catch (error) {
      if (error instanceof SecretDecryptionError) {
        this.logger.error(
          `Credencial do Mercado Pago ilegível no tenant ${requireTenantId(
            'settings.decrypt',
          )}.`,
        );
        throw new ServiceUnavailableException(
          'Credencial de pagamento indisponível. Revise a configuração da loja.',
        );
      }
      throw error;
    }
  }

  private gatewaySecretContext(): string {
    return `settings.mercadoPagoAccessToken:${requireTenantId(
      'settings.encryption',
    )}`;
  }

  /**
   * A lista define ordem e visibilidade; nenhuma seção pode repetir. Um
   * subconjunto é aceito de propósito: quando a plataforma lança uma seção
   * nova, o painel de uma aba aberta antes ainda envia a lista antiga — exigir
   * a lista completa transformaria cada lançamento num erro de validação para
   * o lojista. O que falta é completado na leitura (`mergeHomeSections`).
   */
  /** O pedido referencia o modelo pelo id: dois iguais tornariam a escolha ambígua. */
  private assertValidGiftCardTemplates(ids: string[]): void {
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException(
        'giftCardTemplates não pode repetir o mesmo id.',
      );
    }
  }

  private assertValidHomeSections(keys: string[]): void {
    if (new Set(keys).size !== keys.length) {
      throw new BadRequestException(
        'homeSections não pode repetir a mesma seção.',
      );
    }
  }
}
