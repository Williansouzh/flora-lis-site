import { Injectable, Logger } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection, Types } from 'mongoose';
import { runWithTenant, tenantStoreOf } from 'src/common/tenant-context';
import { ProductsRepository } from '../products/products.repository';
import { SettingsService } from '../settings/settings.service';
import { PLAN_LIMITS } from './plans';
import { TenantDocument, type TenantPlan } from './schemas/tenant.schema';
import { TenantsService } from './tenants.service';

/**
 * Reconcilia o ESTADO da loja quando ela é rebaixada para o plano Grátis.
 *
 * Sem isto, um pro→free deixava a loja com recursos que o plano não permite
 * (mais produtos que o teto, gateway de pagamento ativo, domínio próprio
 * roteando) — um furo de integridade de plano. Aqui:
 *  - desativa (NÃO apaga) os produtos além do teto do Grátis;
 *  - desliga o gateway de pagamento (volta para Pix manual);
 *  - suspende o roteamento do domínio próprio (exige reverificar ao voltar).
 *
 * Idempotente: rodar de novo num estado já reconciliado não faz nada.
 */
@Injectable()
export class PlanReconciliationService {
  private readonly logger = new Logger(PlanReconciliationService.name);

  constructor(
    private readonly products: ProductsRepository,
    private readonly settings: SettingsService,
    private readonly tenants: TenantsService,
    @InjectConnection() private readonly connection: Connection,
  ) {}

  /** Chamado sempre que uma loja passa a valer o plano Grátis. */
  async reconcileToFree(tenant: TenantDocument): Promise<void> {
    return this.reconcileToPlan(tenant, 'free');
  }

  /** Aplica limites ao reduzir qualquer plano, sem apagar histórico. */
  async reconcileToPlan(tenant: TenantDocument, plan: TenantPlan): Promise<void> {
    const limits = PLAN_LIMITS[plan];

    // Produtos e settings são tenant-escopados: abre o contexto da loja.
    await runWithTenant(tenantStoreOf(tenant), async () => {
      if (limits.maxProducts !== null) {
        const deactivated = await this.products.deactivateExcess(
          limits.maxProducts,
        );
        if (deactivated > 0) {
          this.logger.log(
            `Loja ${tenant.slug}: ${deactivated} produto(s) desativado(s) no downgrade.`,
          );
        }
      }

      if (!limits.allowPaymentGateway) {
        const current = await this.settings.getSettings();
        if (current.paymentGateway === 'mercadopago') {
          await this.settings.update({ paymentGateway: 'none' });
          this.logger.log(`Loja ${tenant.slug}: gateway desligado no downgrade.`);
        }
      }
    });

    // Domínio próprio é campo do tenant (não escopado): suspende o roteamento
    // (volta a 'pending' — resolveByHost só aceita 'verified'). Ao voltar ao
    // pro, o lojista reverifica o DNS.
    if (
      !limits.allowCustomDomain &&
      tenant.customDomain &&
      tenant.customDomainStatus === 'verified'
    ) {
      await this.tenants.update(tenant.id as string, {
        customDomainStatus: 'pending',
      });
      this.logger.log(`Loja ${tenant.slug}: domínio próprio suspenso no downgrade.`);
    }

    const tenantId = new Types.ObjectId(tenant.id as string);
    if (!limits.allowFiscal) {
      await this.connection.collection('fiscalprofiles').updateMany(
        { tenantId },
        { $set: { enabled: false, updatedAt: new Date() } },
      );
    }
    if (!limits.allowIntegrations) {
      await this.connection.collection('integrationconfigs').updateMany(
        { tenantId },
        { $set: { webhookActive: false, updatedAt: new Date() } },
      );
    }
    // Canal de conversa: desligar no downgrade evita que o serviço externo
    // continue vendendo por uma loja que já perdeu o recurso.
    if (!limits.allowWhatsapp) {
      await this.connection.collection('whatsappconfigs').updateMany(
        { tenantId },
        { $set: { active: false, updatedAt: new Date() } },
      );
    }
  }
}
