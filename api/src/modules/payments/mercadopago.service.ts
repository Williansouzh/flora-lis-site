import { Injectable, Logger } from '@nestjs/common';

export interface MpPixResult {
  paymentId: string;
  pixCode: string;
  qrCodeBase64?: string;
  status: string;
}

export interface MpCheckoutProResult {
  preferenceId: string;
  checkoutUrl: string;
}

export interface MpPaymentInfo {
  id: string;
  status: 'approved' | 'pending' | 'rejected' | 'cancelled' | string;
  orderId?: string;
  transactionAmount: number;
}

/**
 * Integração com a API REST do Mercado Pago.
 * Usa fetch nativo para evitar dependência de versão do SDK — a API MP v1 é estável.
 */
@Injectable()
export class MercadoPagoService {
  private readonly logger = new Logger(MercadoPagoService.name);
  private readonly baseUrl = 'https://api.mercadopago.com';

  /** Cria um pagamento Pix via Mercado Pago e retorna o BR Code. */
  async createPixPayment(
    accessToken: string,
    params: {
      amount: number; // centavos → convertido para reais
      orderId: string;
      customerName: string;
      customerEmail: string;
      description?: string;
      /** URL do webhook desta loja (carrega o tenant no query string). */
      notificationUrl?: string;
      storeName?: string;
    },
  ): Promise<MpPixResult> {
    const storeName = params.storeName ?? 'Flora & Lis';
    const payload = {
      transaction_amount: params.amount / 100,
      description: params.description ?? `Pedido ${storeName}`,
      payment_method_id: 'pix',
      payer: {
        email: params.customerEmail || 'cliente@floraelis.com.br',
        first_name: params.customerName.split(' ')[0],
        last_name: params.customerName.split(' ').slice(1).join(' ') || '-',
      },
      external_reference: params.orderId,
      statement_descriptor: storeName.slice(0, 22),
      ...(params.notificationUrl ? { notification_url: params.notificationUrl } : {}),
    };

    const res = await fetch(`${this.baseUrl}/v1/payments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
        'X-Idempotency-Key': `order-${params.orderId}`,
      },
      body: JSON.stringify(payload),
    });

    const data = (await res.json()) as {
      id: number;
      status: string;
      point_of_interaction?: {
        transaction_data?: {
          qr_code?: string;
          qr_code_base64?: string;
        };
      };
      error?: string;
      message?: string;
    };

    if (!res.ok) {
      this.logger.error('MP createPixPayment error', data);
      throw new Error(data.message ?? data.error ?? 'Erro ao criar pagamento Pix no Mercado Pago.');
    }

    const txData = data.point_of_interaction?.transaction_data;
    return {
      paymentId: String(data.id),
      pixCode: txData?.qr_code ?? '',
      qrCodeBase64: txData?.qr_code_base64,
      status: data.status,
    };
  }

  /** Cria uma preferência de Checkout Pro (para cartão) e retorna a URL. */
  async createCheckoutProPreference(
    accessToken: string,
    params: {
      items: { title: string; unitPrice: number; quantity: number }[];
      orderId: string;
      customerEmail: string;
      backUrls: { success: string; failure: string; pending: string };
    },
  ): Promise<MpCheckoutProResult> {
    const payload = {
      items: params.items.map((i) => ({
        title: i.title,
        unit_price: i.unitPrice / 100,
        quantity: i.quantity,
        currency_id: 'BRL',
      })),
      payer: { email: params.customerEmail || 'cliente@floraelis.com.br' },
      external_reference: params.orderId,
      back_urls: params.backUrls,
      auto_return: 'approved',
      statement_descriptor: 'Flora & Lis',
    };

    const res = await fetch(`${this.baseUrl}/checkout/preferences`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(payload),
    });

    const data = (await res.json()) as {
      id: string;
      init_point: string;
      error?: string;
      message?: string;
    };

    if (!res.ok) {
      this.logger.error('MP createCheckoutPro error', data);
      throw new Error(data.message ?? data.error ?? 'Erro ao criar preferência de pagamento.');
    }

    return { preferenceId: data.id, checkoutUrl: data.init_point };
  }

  /** Consulta o status de um pagamento por ID. */
  async getPaymentInfo(accessToken: string, paymentId: string): Promise<MpPaymentInfo> {
    const res = await fetch(`${this.baseUrl}/v1/payments/${paymentId}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const data = (await res.json()) as {
      id: number;
      status: string;
      external_reference?: string;
      transaction_amount?: number;
      error?: string;
    };

    if (!res.ok) {
      throw new Error(data.error ?? 'Erro ao consultar pagamento.');
    }

    return {
      id: String(data.id),
      status: data.status,
      orderId: data.external_reference,
      transactionAmount: (data.transaction_amount ?? 0) * 100,
    };
  }
}
