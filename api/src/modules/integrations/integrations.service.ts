import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { randomBytes } from 'node:crypto';
import { Model } from 'mongoose';
import { currentTenantId } from 'src/common/tenant-context';
import { SecretEncryptionService } from 'src/common/security/secret-encryption.service';
import { WebhookDispatcherService } from '../communications/webhook-dispatcher.service';
import { assertPublicHttpsUrl } from '../communications/webhook-url';
import { UpdateIntegrationDto } from './dto/update-integration.dto';
import { IntegrationConfig, IntegrationConfigDocument } from './schemas/integration-config.schema';
import { IntegrationEventType } from './integration-events';

/**
 * Configuração de webhooks da loja.
 *
 * A partir do incremento 023 este serviço **não entrega mais nada**: ele
 * mantém a configuração e espelha-a como assinatura. Quem entrega (com
 * tentativa persistida, retry e DLQ) é o dispatcher de comunicações — assim
 * um endpoint fora do ar não reprocessa o pedido inteiro na outbox.
 */
@Injectable()
export class IntegrationsService {
  constructor(
    @InjectModel(IntegrationConfig.name) private readonly model: Model<IntegrationConfigDocument>,
    private readonly encryption: SecretEncryptionService,
    private readonly webhooks: WebhookDispatcherService,
  ) {}

  async get() {
    const config = await this.model.findOne().exec();
    return this.view(config);
  }

  async update(dto: UpdateIntegrationDto) {
    if (dto.webhookUrl) assertPublicHttpsUrl(dto.webhookUrl);
    let config = await this.model.findOne().exec();
    if (!config) config = new this.model();
    let secret: string | undefined;
    if (dto.rotateSecret || !config.webhookSecretEncrypted) {
      secret = `whsec_${randomBytes(24).toString('base64url')}`;
      config.webhookSecretEncrypted = this.encryption.encrypt(secret, this.context());
    }
    if (dto.webhookUrl !== undefined) config.webhookUrl = dto.webhookUrl.trim();
    if (dto.webhookActive !== undefined) config.webhookActive = dto.webhookActive;
    if (dto.webhookEvents !== undefined) config.webhookEvents = [...new Set(dto.webhookEvents)];
    if (config.webhookActive && !config.webhookUrl) {
      throw new BadRequestException('Informe a URL antes de ativar o webhook.');
    }
    await config.save();
    await this.webhooks.syncSubscription({
      url: config.webhookUrl,
      events: config.webhookEvents,
      active: config.webhookActive,
      secretEncrypted: config.webhookSecretEncrypted,
    });
    return { ...(await this.view(config)), secret };
  }

  /**
   * Registra o evento para entrega. Não faz requisição: retorna assim que a
   * entrega está persistida, e falha de parceiro não sobe para o chamador.
   */
  async deliver(
    event: IntegrationEventType,
    data: unknown,
    eventId?: string,
  ): Promise<void> {
    await this.webhooks.enqueue(
      event,
      (data ?? {}) as Record<string, unknown>,
      eventId ?? `${event}:${randomBytes(12).toString('hex')}`,
    );
  }

  private async view(config: IntegrationConfigDocument | null) {
    const health = config?.webhookUrl
      ? await this.webhooks.healthOf(config.webhookUrl)
      : null;
    return {
      webhookUrl: config?.webhookUrl ?? '',
      webhookActive: config?.webhookActive ?? false,
      webhookEvents: config?.webhookEvents ?? [
        'order.created',
        'order.placed',
        'order.status_changed',
      ],
      hasSecret: Boolean(config?.webhookSecretEncrypted),
      // A saúde vem da assinatura, que é quem realmente tenta entregar.
      lastDeliveryAt: health?.lastDeliveryAt ?? config?.lastDeliveryAt ?? null,
      lastDeliveryError:
        health?.lastDeliveryError ?? config?.lastDeliveryError ?? '',
      endpointState: health?.state ?? 'healthy',
    };
  }

  private context() {
    return `${currentTenantId()}:integration:webhook`;
  }
}
