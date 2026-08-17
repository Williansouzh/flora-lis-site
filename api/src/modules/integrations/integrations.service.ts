import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { createHmac, randomBytes } from 'node:crypto';
import { Model } from 'mongoose';
import { currentTenantId } from 'src/common/tenant-context';
import { SecretEncryptionService } from 'src/common/security/secret-encryption.service';
import { UpdateIntegrationDto } from './dto/update-integration.dto';
import { IntegrationConfig, IntegrationConfigDocument } from './schemas/integration-config.schema';
import { IntegrationEventType } from './integration-events';

@Injectable()
export class IntegrationsService {
  constructor(
    @InjectModel(IntegrationConfig.name) private readonly model: Model<IntegrationConfigDocument>,
    private readonly encryption: SecretEncryptionService,
  ) {}

  async get() {
    const config = await this.model.findOne().exec();
    return this.view(config);
  }

  async update(dto: UpdateIntegrationDto) {
    if (dto.webhookUrl) this.assertSafeUrl(dto.webhookUrl);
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
    return { ...this.view(config), secret };
  }

  async deliver(event: IntegrationEventType, data: unknown) {
    const config = await this.model.findOne({ webhookActive: true, webhookEvents: event }).exec();
    if (!config?.webhookUrl || !config.webhookSecretEncrypted) return;
    this.assertSafeUrl(config.webhookUrl);
    const body = JSON.stringify({
      id: randomBytes(12).toString('hex'),
      event,
      occurredAt: new Date().toISOString(),
      data,
    });
    const secret = this.encryption.decrypt(config.webhookSecretEncrypted, this.context()).plaintext;
    const signature = createHmac('sha256', secret).update(body).digest('hex');
    try {
      const response = await fetch(config.webhookUrl, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'user-agent': 'FloraLis-Webhooks/1.0',
          'x-flora-signature': `sha256=${signature}`,
        },
        body,
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      await this.model.updateOne({ _id: config.id }, {
        $set: { lastDeliveryAt: new Date(), lastDeliveryError: '' },
      }).exec();
    } catch (error) {
      const message = (error instanceof Error ? error.message : 'Falha de entrega').slice(0, 300);
      await this.model.updateOne({ _id: config.id }, { $set: { lastDeliveryError: message } }).exec();
      throw new Error(`Webhook: ${message}`);
    }
  }

  private view(config: IntegrationConfigDocument | null) {
    return {
      webhookUrl: config?.webhookUrl ?? '',
      webhookActive: config?.webhookActive ?? false,
      webhookEvents: config?.webhookEvents ?? [
        'order.created',
        'order.placed',
        'order.status_changed',
      ],
      hasSecret: Boolean(config?.webhookSecretEncrypted),
      lastDeliveryAt: config?.lastDeliveryAt ?? null,
      lastDeliveryError: config?.lastDeliveryError ?? '',
    };
  }

  private context() {
    return `${currentTenantId()}:integration:webhook`;
  }

  private assertSafeUrl(value: string) {
    const url = new URL(value);
    if (url.protocol !== 'https:') throw new BadRequestException('O webhook deve usar HTTPS.');
    const host = url.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1' || host === '::1' ||
      host.startsWith('10.') || host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)) {
      throw new BadRequestException('Endereço privado não é permitido.');
    }
  }
}
