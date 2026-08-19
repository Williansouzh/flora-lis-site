import {
  BadGatewayException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { currentTenant } from 'src/common/tenant-context';
import { AuditService } from '../audit/audit.service';
import { PixService } from '../payments/pix.service';
import { MercadoPagoService } from '../payments/mercadopago.service';
import { PaymentLedgerService } from '../payments/payment-ledger.service';
import { SettingsService } from '../settings/settings.service';
import { OperationalMetricsService } from '../observability/operational-metrics.service';
import { OrderDocument } from './schemas/order.schema';
import { OrdersRepository } from './orders.repository';

const PAYMENT_INITIALIZATION_LEASE_MS = 60_000;
const MAX_PAYMENT_INITIALIZATION_BACKOFF_MS = 60 * 60_000;

export interface CheckoutPaymentConfig {
  settings: {
    paymentGateway?: string;
    mercadoPagoOfflineFallbackEnabled?: boolean;
    pixKey?: string;
    pixReceiverName?: string;
    pixCity?: string;
  };
  mercadoPagoAccessToken: string;
}

interface PixChargeResult {
  pixCode: string;
  gatewayPaymentId: string | null;
  paymentRail: 'mercadopago' | 'pix_offline';
  fallbackUsed: boolean;
  fallbackReason?: string;
}

/**
 * Saga entre "pedido persistido" e "instrução Pix disponível": lease
 * distribuído, retomada idempotente e contingência por política explícita.
 */
@Injectable()
export class PaymentInitializationService {
  private readonly logger = new Logger(PaymentInitializationService.name);

  constructor(
    private readonly repo: OrdersRepository,
    private readonly pix: PixService,
    private readonly mp: MercadoPagoService,
    private readonly settingsService: SettingsService,
    private readonly audit: AuditService,
    private readonly config: ConfigService,
    private readonly metrics: OperationalMetricsService,
    private readonly ledger: PaymentLedgerService,
  ) {}

  /**
   * Toma um lease antes da rede e persiste o resultado. O ID idempotente do MP
   * é derivado do accessToken, então browser, cron e outra instância podem
   * retomar a mesma saga sem criar cobranças distintas.
   */
  async initialize(
    order: OrderDocument,
    force: boolean,
    paymentConfig?: CheckoutPaymentConfig,
  ): Promise<OrderDocument> {
    if (
      order.paymentInitializationStatus === 'ready' ||
      Boolean(order.pixCode || order.gatewayPaymentId)
    ) {
      return order;
    }

    const claimed = await this.repo.claimPaymentInitialization(
      order.id,
      new Date(Date.now() + PAYMENT_INITIALIZATION_LEASE_MS),
      force,
    );
    if (!claimed) {
      const current = await this.repo.findById(order.id);
      if (
        current &&
        (current.paymentInitializationStatus === 'ready' ||
          Boolean(current.pixCode || current.gatewayPaymentId))
      ) {
        return current;
      }
      throw new ServiceUnavailableException(
        'O pagamento deste pedido já está sendo preparado. Tente novamente em instantes.',
      );
    }

    try {
      const config =
        paymentConfig ?? (await this.settingsService.getCheckoutSettings());
      const result = await this.resolvePixCharge({
        settings: config.settings,
        mercadoPagoAccessToken: config.mercadoPagoAccessToken,
        amount: claimed.total,
        accessToken: claimed.accessToken,
        customerName: claimed.customerName,
        customerEmail: claimed.customerEmail ?? '',
      });
      const completed = await this.repo.completePaymentInitialization(
        claimed.id,
        result,
      );
      if (!completed) {
        throw new Error(
          'A instrução de pagamento foi criada, mas não pôde ser persistida.',
        );
      }

      // Ledger best-effort: a instrução de pagamento já está persistida e não
      // pode ser desfeita por uma falha de escrita do eixo financeiro.
      await this.ledger.markInitialized(
        claimed.id,
        result.paymentRail,
        result.gatewayPaymentId,
      );

      if (result.fallbackUsed) {
        this.metrics.paymentFallbackUsed();
        this.logger.error(
          `Pedido ${claimed.id}: contingência Pix offline ativada (${result.fallbackReason ?? 'falha no gateway'}).`,
        );
        await this.audit.record({
          action: 'order.payment_fallback',
          entity: 'order',
          entityId: claimed.id,
          changedFields: ['paymentRail', 'paymentFallbackUsed'],
          summary:
            'Mercado Pago indisponível; política da loja ativou Pix direto com confirmação manual.',
        });
      } else if (claimed.paymentInitializationAttempts > 1) {
        this.metrics.paymentInitializationRecovered();
        await this.audit.record({
          action: 'order.payment_initialization_recovered',
          entity: 'order',
          entityId: claimed.id,
          changedFields: ['paymentInitializationStatus', 'paymentRail'],
          summary: 'Inicialização do pagamento recuperada por retry idempotente.',
        });
      }
      return completed;
    } catch (error) {
      const message = this.safeError(error);
      const delay = Math.min(
        30_000 *
          2 ** Math.max(0, claimed.paymentInitializationAttempts - 1),
        MAX_PAYMENT_INITIALIZATION_BACKOFF_MS,
      );
      await this.repo.failPaymentInitialization(
        claimed.id,
        message,
        new Date(Date.now() + delay),
      );
      this.metrics.paymentInitializationFailed();
      this.logger.error(
        `Pedido ${claimed.id}: inicialização do pagamento falhou: ${message}`,
      );
      await this.audit.record({
        action: 'order.payment_initialization_failed',
        entity: 'order',
        entityId: claimed.id,
        changedFields: ['paymentInitializationStatus'],
        summary: `Cobrança não criada; retry automático agendado. Motivo: ${message}`,
      });
      throw new BadGatewayException(
        'O pedido foi reservado, mas o pagamento não pôde ser preparado. Tente finalizar novamente; a cobrança não será duplicada.',
      );
    }
  }

  /** Cron/operador retoma inicializações falhas ou leases abandonados. */
  async recoverDue(limit = 25): Promise<void> {
    const due = await this.repo.findPaymentInitializationsDue(limit);
    for (const order of due) {
      try {
        await this.initialize(order, false);
      } catch (error) {
        this.logger.warn(
          `Recuperação de pagamento ${order.id}: ${this.safeError(error)}`,
        );
      }
    }
  }

  /**
   * Código Pix do pedido: via Mercado Pago quando configurado; caso contrário,
   * BR Code com a chave da loja. A troca MP → Pix direto só ocorre quando a
   * política de contingência foi habilitada explicitamente.
   */
  private async resolvePixCharge(input: {
    settings: CheckoutPaymentConfig['settings'];
    mercadoPagoAccessToken: string;
    amount: number;
    accessToken: string;
    customerName: string;
    customerEmail: string;
  }): Promise<PixChargeResult> {
    const { settings, amount, accessToken } = input;

    const buildOfflinePix = (): string => {
      if (!settings.pixKey) return '';
      const { brcode } = this.pix.buildCharge({
        amount,
        txid: accessToken.replace(/-/g, ''),
        key: settings.pixKey,
        receiverName: settings.pixReceiverName || currentTenant()?.name || 'Loja',
        city: settings.pixCity || 'BRASIL',
      });
      return brcode;
    };

    if (settings.paymentGateway !== 'mercadopago') {
      return {
        pixCode: buildOfflinePix(),
        gatewayPaymentId: null,
        paymentRail: 'pix_offline',
        fallbackUsed: false,
      };
    }

    try {
      const mpToken = input.mercadoPagoAccessToken;
      if (!mpToken) {
        throw new Error('Credencial do Mercado Pago não está configurada.');
      }
      const tenant = currentTenant();
      const apiPublicUrl = this.config.get<string>('apiPublicUrl') ?? '';
      const mpResult = await this.mp.createPixPayment(mpToken, {
        amount,
        orderId: accessToken,
        customerName: input.customerName,
        customerEmail: input.customerEmail,
        storeName: tenant?.name,
        notificationUrl:
          apiPublicUrl && tenant
            ? `${apiPublicUrl}/payments/webhook?tenant=${tenant.slug}`
            : undefined,
      });
      if (!mpResult.pixCode || !mpResult.paymentId) {
        throw new Error('Mercado Pago respondeu sem instrução Pix completa.');
      }
      return {
        pixCode: mpResult.pixCode,
        gatewayPaymentId: mpResult.paymentId,
        paymentRail: 'mercadopago',
        fallbackUsed: false,
      };
    } catch (error) {
      const reason = this.safeError(error);
      if (settings.mercadoPagoOfflineFallbackEnabled) {
        const pixCode = buildOfflinePix();
        if (pixCode) {
          return {
            pixCode,
            gatewayPaymentId: null,
            paymentRail: 'pix_offline',
            fallbackUsed: true,
            fallbackReason: reason,
          };
        }
      }
      throw error;
    }
  }

  private safeError(error: unknown): string {
    const message =
      error instanceof Error
        ? error.message
        : 'Erro desconhecido ao preparar pagamento.';
    return message.replace(/Bearer\s+\S+/gi, 'Bearer [redacted]').slice(0, 500);
  }
}
