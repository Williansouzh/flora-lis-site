import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import configuration from './config/configuration';
import { envValidationSchema } from './config/env.validation';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { ApiEnvelopeInterceptor } from './common/interceptors/api-envelope.interceptor';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { ServiceTokenGuard } from './common/guards/service-token.guard';
import { RequestContextMiddleware } from './common/middleware/request-context.middleware';
import { rateLimitTracker } from './common/rate-limit/client-tracker';
import { MongoThrottlerStorage } from './common/rate-limit/mongo-throttler.storage';
import { RateLimitStorageModule } from './common/rate-limit/rate-limit-storage.module';
import { CronLockModule } from './common/scheduling/cron-lock.module';
import { RedisModule } from './common/redis/redis.module';
import { RolesGuard } from './common/guards/roles.guard';
import { PlanFeatureGuard } from './common/guards/plan-feature.guard';
import { DatabaseModule } from './modules/database/database.module';
import { MailModule } from './modules/mail/mail.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { CustomersModule } from './modules/customers/customers.module';
import { ProductsModule } from './modules/products/products.module';
import { EventsModule } from './modules/events/events.module';
import { CampaignsModule } from './modules/campaigns/campaigns.module';
import { ShowcaseModule } from './modules/showcase/showcase.module';
import { OrdersModule } from './modules/orders/orders.module';
import { PickupPointsModule } from './modules/pickup-points/pickup-points.module';
import { SettingsModule } from './modules/settings/settings.module';
import { StockModule } from './modules/stock/stock.module';
import { MetricsModule } from './modules/metrics/metrics.module';
import { CashSessionsModule } from './modules/cash-sessions/cash-sessions.module';
import { HealthModule } from './modules/health/health.module';
import { CouponsModule } from './modules/coupons/coupons.module';
import { ReviewsModule } from './modules/reviews/reviews.module';
import { CustomOrdersModule } from './modules/custom-orders/custom-orders.module';
import { TenantsModule } from './modules/tenants/tenants.module';
import { I18nModule } from './modules/i18n/i18n.module';
import { TenantResolverMiddleware } from './modules/tenants/tenant-resolver.middleware';
import { BillingModule } from './modules/billing/billing.module';
import { DeliveryZonesModule } from './modules/delivery-zones/delivery-zones.module';
import { AuditModule } from './modules/audit/audit.module';
import { PrivacyModule } from './modules/privacy/privacy.module';
import { ObservabilityModule } from './modules/observability/observability.module';
import { StorageModule } from './modules/storage/storage.module';
import { FiscalModule } from './modules/fiscal/fiscal.module';
import { IntegrationsModule } from './modules/integrations/integrations.module';
import { CommunicationsModule } from './modules/communications/communications.module';
import { WhatsappModule } from './modules/whatsapp/whatsapp.module';
import { AccessModule } from './modules/access/access.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { CrmModule } from './modules/crm/crm.module';
import { CommercialModule } from './modules/commercial/commercial.module';
import { FinanceModule } from './modules/finance/finance.module';
import { LoyaltyModule } from './modules/loyalty/loyalty.module';
import { OutreachModule } from './modules/outreach/outreach.module';
import { InventoryModule } from './modules/inventory/inventory.module';
import { CompositionsModule } from './modules/compositions/compositions.module';
import { CatalogModule } from './modules/catalog/catalog.module';
import { DeliveryCapacityModule } from './modules/delivery-capacity/delivery-capacity.module';
import { AvailabilityModule } from './modules/availability/availability.module';
import { ProductionModule } from './modules/production/production.module';
import { SubstitutionModule } from './modules/substitution/substitution.module';
import { RealtimeModule } from './common/realtime/realtime.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
      validationSchema: envValidationSchema,
      validationOptions: { abortEarly: true },
    }),
    RealtimeModule,
    ScheduleModule.forRoot(),
    RedisModule,
    CronLockModule,
    DatabaseModule,
    ThrottlerModule.forRootAsync({
      imports: [RateLimitStorageModule],
      inject: [MongoThrottlerStorage],
      useFactory: (storage: MongoThrottlerStorage) => ({
        throttlers: [{ ttl: 60_000, limit: 100, blockDuration: 60_000 }],
        storage,
        getTracker: (request) => rateLimitTracker(request),
      }),
    }),
    ObservabilityModule,
    MailModule,
    TenantsModule,
    I18nModule,
    AuthModule,
    UsersModule,
    CustomersModule,
    ProductsModule,
    EventsModule,
    CampaignsModule,
    ShowcaseModule,
    OrdersModule,
    CashSessionsModule,
    PickupPointsModule,
    SettingsModule,
    StockModule,
    StorageModule,
    MetricsModule,
    HealthModule,
    CouponsModule,
    ReviewsModule,
    CustomOrdersModule,
    BillingModule,
    DeliveryZonesModule,
    AuditModule,
    PrivacyModule,
    FiscalModule,
    IntegrationsModule,
    CommunicationsModule,
    WhatsappModule,
    AccessModule,
    AnalyticsModule,
    CrmModule,
    CommercialModule,
    FinanceModule,
    LoyaltyModule,
    OutreachModule,
    InventoryModule,
    CompositionsModule,
    CatalogModule,
    DeliveryCapacityModule,
    AvailabilityModule,
    ProductionModule,
    SubstitutionModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ServiceTokenGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: PlanFeatureGuard },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_INTERCEPTOR, useClass: ApiEnvelopeInterceptor },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    // Correlação/telemetria começam antes da resolução de tenant para também
    // cobrirem 401, host inválido e loja suspensa.
    consumer
      .apply(RequestContextMiddleware, TenantResolverMiddleware)
      .forRoutes('*');
  }
}
