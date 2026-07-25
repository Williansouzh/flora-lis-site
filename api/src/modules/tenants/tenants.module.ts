import { Global, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { UsersModule } from '../users/users.module';
import { ProductsModule } from '../products/products.module';
import { Tenant, TenantSchema } from './schemas/tenant.schema';
import { TenantBootstrapService } from './tenant-bootstrap.service';
import { TenantsController } from './tenants.controller';
import { TenantsService } from './tenants.service';
import { CustomDomainService } from './custom-domain.service';
import { TenantPurgeService } from './tenant-purge.service';
import { AiCopyService } from './ai-copy.service';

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
    // Só para contar o catálogo em GET /tenants/me (uso do plano). Não há
    // ciclo: ProductsModule consome o TenantsService pelo escopo @Global.
    ProductsModule,
  ],
  controllers: [TenantsController],
  providers: [
    TenantsService,
    TenantBootstrapService,
    CustomDomainService,
    TenantPurgeService,
    AiCopyService,
  ],
  exports: [TenantsService, CustomDomainService, AiCopyService],
})
export class TenantsModule {}
