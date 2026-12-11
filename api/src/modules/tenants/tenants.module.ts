import { Global, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from '../auth/auth.module';
import { UsersModule } from '../users/users.module';
import { ProductsModule } from '../products/products.module';
import { Tenant, TenantSchema } from './schemas/tenant.schema';
import { TenantBootstrapService } from './tenant-bootstrap.service';
import { TenantsController } from './tenants.controller';
import { TenantsController as TenantDomainsController } from './tenant-domains.controller';
import { TenantsController as TenantGoLiveController } from './tenant-go-live.controller';
import { TenantsController as TenantPlatformController } from './tenant-platform.controller';
import { TenantsController as TenantSignupController } from './tenant-signup.controller';
import { TenantsService } from './tenants.service';
import { CustomDomainService } from './custom-domain.service';
import { TenantPurgeService } from './tenant-purge.service';
import { AiCopyService } from './ai-copy.service';
import { PlanReconciliationService } from './plan-reconciliation.service';
import { GoLiveService } from './go-live.service';
import { SettingsModule } from '../settings/settings.module';
import { TenantPlatformQueryService } from './tenant-platform-query.service';
import { TenantHostResolverService } from './tenant-host-resolver.service';

/**
 * Global: o TenantsService é usado pelo middleware de resolução (toda request)
 * e por módulos de domínio para checar limites de plano — importar em cada um
 * criaria ruído sem benefício.
 */
@Global()
@Module({
  imports: [
    MongooseModule.forFeature([{ name: Tenant.name, schema: TenantSchema }]),
    UsersModule,
    // Só o cadastro usa: gera o grant do login automático pós-criação da loja.
    // AuthModule não importa TenantsModule (o AuthService usa o TenantsService
    // pelo escopo @Global), então não há ciclo.
    AuthModule,
    // Só para contar o catálogo em GET /tenants/me (uso do plano). Não há
    // ciclo: ProductsModule consome o TenantsService pelo escopo @Global.
    ProductsModule,
    // Para a reconciliação de downgrade desligar o gateway. SettingsModule NÃO
    // importa TenantsModule (usa o TenantsService @Global), então sem ciclo.
    SettingsModule,
  ],
  controllers: [
    TenantsController,
    TenantDomainsController,
    TenantGoLiveController,
    TenantPlatformController,
    TenantSignupController,
  ],
  providers: [
    TenantsService,
    TenantBootstrapService,
    CustomDomainService,
    TenantPurgeService,
    AiCopyService,
    PlanReconciliationService,
    GoLiveService,
    TenantPlatformQueryService,
    TenantHostResolverService,
  ],
  exports: [
    TenantsService,
    CustomDomainService,
    AiCopyService,
    PlanReconciliationService,
  ],
})
export class TenantsModule {}
