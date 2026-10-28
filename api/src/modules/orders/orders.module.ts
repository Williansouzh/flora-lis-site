import { Module } from '@nestjs/common';
import { TransactionRunner } from 'src/common/transaction.runner';
import { MongooseModule } from '@nestjs/mongoose';
import { ProductsModule } from '../products/products.module';
import { CompositionsPersistenceModule } from '../compositions/compositions-persistence.module';
import { StockModule } from '../stock/stock.module';
import { PaymentsModule } from '../payments/payments.module';
import { PaymentLedgerModule } from '../payments/payment-ledger.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PickupPointsModule } from '../pickup-points/pickup-points.module';
import { SettingsModule } from '../settings/settings.module';
import { CouponsModule } from '../coupons/coupons.module';
import { DeliveryZonesModule } from '../delivery-zones/delivery-zones.module';
import { DeliveryCapacityModule } from '../delivery-capacity/delivery-capacity.module';
import { CashSessionsModule } from '../cash-sessions/cash-sessions.module';
import { PaymentsController } from '../payments/payments.controller';
import { PaymentWebhookService } from '../payments/payment-webhook.service';
import { PaymentLedgerReconciliationService } from '../payments/payment-ledger-reconciliation.service';
import { ManualPaymentController } from '../payments/manual-payment.controller';
import {
  PaymentWebhookEvent,
  PaymentWebhookEventSchema,
} from '../payments/schemas/payment-webhook-event.schema';
import { OutboxRepository } from '../outbox/outbox.repository';
import { OutboxWorkerService } from '../outbox/outbox-worker.service';
import {
  OutboxEvent,
  OutboxEventSchema,
} from '../outbox/schemas/outbox-event.schema';
import { Order, OrderSchema } from './schemas/order.schema';
import { OrdersController } from './orders.controller';
import { OrdersRepository } from './orders.repository';
import { AbandonedOrderService } from './abandoned-order.service';
import { CheckoutService } from './checkout.service';
import { PaymentInitializationService } from './payment-initialization.service';
import { OrderRefundService } from './order-refund.service';
import { OrderResolutionService } from './order-resolution.service';
import { PosSaleService } from './pos-sale.service';
import { OrderStatusService } from './order-status.service';
import { OrderLoyaltyService } from './order-loyalty.service';
import { OrderQueryService } from './order-query.service';
import { FiscalModule } from '../fiscal/fiscal.module';
import { IntegrationsModule } from '../integrations/integrations.module';
import { CommunicationsModule } from '../communications/communications.module';
import { AnalyticsModule } from '../analytics/analytics.module';
import { FinanceModule } from '../finance/finance.module';
import { LoyaltyModule } from '../loyalty/loyalty.module';
import { MailModule } from '../mail/mail.module';
import { OrderReadRepository } from './order-read.repository';
import { OrderPaymentInitializationRepository } from './order-payment-initialization.repository';
import { OrderRefundRepository } from './order-refund.repository';
import { OrderWriteRepository } from './order-write.repository';
import { OrderSnapshotService } from './order-snapshot.service';
import { CheckoutWorkflowService } from './checkout-workflow.service';
import { CheckoutStrictValidator } from './checkout-strict.validator';
import {
  CheckoutAttempt,
  CheckoutAttemptSchema,
} from './schemas/checkout-attempt.schema';
import { AvailabilityModule } from '../availability/availability.module';
import { FulfillmentModule } from '../fulfillment/fulfillment.module';
import { ProductionModule } from '../production/production.module';
import { SubstitutionModule } from '../substitution/substitution.module';
import { SubstitutionOrchestratorService } from './substitution-orchestrator.service';
import { SubstitutionAdminController } from './substitution.controller';
import { InventoryModule } from '../inventory/inventory.module';
import { FulfillmentOrchestratorService } from './fulfillment-orchestrator.service';
import { FulfillmentController } from './fulfillment.controller';
import { StateTransitionsModule } from '../state-transitions/state-transitions.module';
import { AuthModule } from '../auth/auth.module';
import { BouquetApprovalController } from './bouquet-approval.controller';
import { BouquetApprovalService } from './bouquet-approval.service';
import { BouquetPreviewRepository } from './bouquet-preview.repository';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Order.name, schema: OrderSchema },
      {
        name: PaymentWebhookEvent.name,
        schema: PaymentWebhookEventSchema,
      },
      { name: OutboxEvent.name, schema: OutboxEventSchema },
      { name: CheckoutAttempt.name, schema: CheckoutAttemptSchema },
    ]),
    ProductsModule,
    CompositionsPersistenceModule,
    StockModule,
    PaymentsModule,
    PaymentLedgerModule,
    NotificationsModule,
    PickupPointsModule,
    SettingsModule,
    CouponsModule,
    DeliveryZonesModule,
    DeliveryCapacityModule,
    AvailabilityModule,
    FulfillmentModule,
    ProductionModule,
    SubstitutionModule,
    InventoryModule,
    CashSessionsModule,
    FiscalModule,
    IntegrationsModule,
    CommunicationsModule,
    AnalyticsModule,
    FinanceModule,
    LoyaltyModule,
    MailModule,
    StateTransitionsModule,
    AuthModule,
  ],
  controllers: [
    OrdersController,
    PaymentsController,
    ManualPaymentController,
    FulfillmentController,
    SubstitutionAdminController,
    BouquetApprovalController,
  ],
  providers: [
    // O antigo OrdersService foi particionado por fronteira de workflow:
    // checkout, saga de cobrança, reembolso, máquina de estados e leituras.
    CheckoutService,
    CheckoutWorkflowService,
    CheckoutStrictValidator,
    FulfillmentOrchestratorService,
    SubstitutionOrchestratorService,
    BouquetApprovalService,
    BouquetPreviewRepository,
    PaymentInitializationService,
    OrderRefundService,
    OrderResolutionService,
    PosSaleService,
    OrderStatusService,
    OrderQueryService,
    OrderLoyaltyService,
    OrdersRepository,
    OrderReadRepository,
    OrderPaymentInitializationRepository,
    OrderRefundRepository,
    OrderWriteRepository,
    OrderSnapshotService,
    OutboxRepository,
    OutboxWorkerService,
    PaymentWebhookService,
    PaymentLedgerReconciliationService,
    TransactionRunner,
    AbandonedOrderService,
  ],
  // Exportado para os módulos que precisam LER o pedido para validar algo do
  // seu próprio domínio (avaliação exige compra entregue). A escrita continua
  // aqui dentro: quem exporta repositório não exporta regra.
  exports: [OrdersRepository],
})
export class OrdersModule {}
