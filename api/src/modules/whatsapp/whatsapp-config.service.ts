import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SecretEncryptionService } from 'src/common/security/secret-encryption.service';
import {
  currentTenantId,
  runWithTenant,
  tenantStoreOf,
} from 'src/common/tenant-context';
import { PLAN_LIMITS } from '../tenants/plans';
import { TenantsService } from '../tenants/tenants.service';
import type { TenantDocument } from '../tenants/schemas/tenant.schema';
import { UpdateWhatsappConfigDto } from './dto/whatsapp.dto';
import { WhatsappRepository } from './whatsapp.repository';
import {
  WhatsappConfigDocument,
  WhatsappTemplateKey,
} from './schemas/whatsapp-config.schema';

export interface ResolvedChannel {
  tenantId: string;
  tenantHost: string;
  displayNumber: string;
  accessToken: string;
  templates: Record<string, string>;
}

/**
 * Configuração e resolução do canal WhatsApp (D-021).
 *
 * O serviço de conversa não guarda credencial de loja nenhuma: ele chega com o
 * `phoneNumberId` da mensagem e recebe daqui o host e o token daquela loja. O
 * core continua sendo a fonte da verdade, e desligar o canal é uma escrita
 * neste documento — não um deploy do serviço.
 */
@Injectable()
export class WhatsappConfigService {
  private readonly platformDomain: string;

  constructor(
    private readonly repo: WhatsappRepository,
    private readonly encryption: SecretEncryptionService,
    private readonly tenants: TenantsService,
    config: ConfigService,
  ) {
    this.platformDomain =
      config.get<string>('platformDomain') ?? 'floraelis.com.br';
  }

  async get() {
    return this.view(await this.repo.config());
  }

  async update(dto: UpdateWhatsappConfigDto) {
    const config = (await this.repo.config()) ?? this.repo.newConfig();
    if (dto.wabaId !== undefined) config.wabaId = dto.wabaId.trim();
    if (dto.phoneNumberId !== undefined) {
      config.phoneNumberId = dto.phoneNumberId.trim() || null;
    }
    if (dto.displayNumber !== undefined) {
      config.displayNumber = dto.displayNumber.trim();
    }
    if (dto.templates !== undefined) {
      config.templates = dto.templates.map((template: { key: string; name: string }) => ({
        key: template.key as WhatsappTemplateKey,
        name: template.name.trim(),
      }));
    }
    if (dto.accessToken !== undefined) {
      config.accessTokenEncrypted = dto.accessToken
        ? this.encryption.encrypt(dto.accessToken, this.context())
        : '';
    }
    if (dto.active !== undefined) config.active = dto.active;

    if (config.active) {
      // Ligar o canal sem credencial produziria conversa que nunca responde.
      if (!config.wabaId || !config.phoneNumberId || !config.accessTokenEncrypted) {
        throw new BadRequestException(
          'Informe WABA, número e token antes de ativar o canal.',
        );
      }
    }

    try {
      await config.save();
    } catch (err) {
      if ((err as { code?: number }).code !== 11000) throw err;
      throw new ConflictException(
        'Este número já está vinculado a outra loja.',
      );
    }
    return this.view(config);
  }

  /**
   * Resolve a loja pelo número da Meta, para o serviço de conversa.
   *
   * Recusa loja suspensa ou sem o recurso no plano: o canal não pode continuar
   * vendendo por uma loja que o painel já bloqueou.
   */
  async resolve(phoneNumberId: string): Promise<ResolvedChannel> {
    const config = await this.repo.findByPhoneNumberId(phoneNumberId);
    if (!config) throw new NotFoundException('Número não atende nenhuma loja.');

    // `tenantId` é carimbado pelo plugin de escopo, fora da classe do schema.
    const tenantId = String(
      (config as unknown as { tenantId: unknown }).tenantId,
    );
    const tenant = await this.tenants.findById(tenantId);
    if (!tenant || tenant.status !== 'active') {
      throw new NotFoundException('Número não atende nenhuma loja.');
    }
    if (!PLAN_LIMITS[tenant.effectivePlan].allowWhatsapp) {
      throw new NotFoundException('Número não atende nenhuma loja.');
    }
    if (!config.accessTokenEncrypted) {
      throw new NotFoundException('Número não atende nenhuma loja.');
    }

    // O cofre é escopado por loja: decifrar exige o contexto dela.
    const accessToken = runWithTenant(tenantStoreOf(tenant), () =>
      this.encryption.decrypt(
        config.accessTokenEncrypted,
        `${String(tenant.id)}:whatsapp:cloud-api`,
      ),
    ).plaintext;

    return {
      tenantId: String(tenant.id),
      tenantHost: this.hostOf(tenant),
      displayNumber: config.displayNumber,
      accessToken,
      templates: Object.fromEntries(
        config.templates.map((template) => [template.key, template.name]),
      ),
    };
  }

  private hostOf(tenant: TenantDocument): string {
    return tenant.customDomain && tenant.customDomainStatus === 'verified'
      ? tenant.customDomain
      : `${tenant.slug}.${this.platformDomain}`;
  }

  /** O token nunca sai daqui: a tela só sabe se existe. */
  private view(config: WhatsappConfigDocument | null) {
    return {
      wabaId: config?.wabaId ?? '',
      phoneNumberId: config?.phoneNumberId ?? '',
      displayNumber: config?.displayNumber ?? '',
      templates: (config?.templates ?? []).map((template) => ({
        key: template.key,
        name: template.name,
      })),
      active: config?.active ?? false,
      hasAccessToken: Boolean(config?.accessTokenEncrypted),
    };
  }

  private context() {
    return `${currentTenantId()}:whatsapp:cloud-api`;
  }
}
