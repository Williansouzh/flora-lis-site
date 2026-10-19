import { Injectable, Logger } from '@nestjs/common';

/**
 * Nome usado só quando a cobrança não conhece a loja (contexto de tenant
 * ausente). É a marca da PLATAFORMA, não a de uma floricultura: cravar o nome
 * de uma loja aqui manda essa marca para o extrato de clientes de outras.
 */
const FALLBACK_STORE_NAME = 'Floruna';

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

export interface MpRefundResult {
  refundId: string;
  status: string;
  amount: number;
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
    const storeName = params.storeName ?? FALLBACK_STORE_NAME;
    const payload = {
      transaction_amount: params.amount / 100,
      description: params.description ?? `Pedido ${storeName}`,
      payment_method_id: 'pix',
      payer: {
        email: params.customerEmail || 'cliente@floruna.com.br',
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
      signal: AbortSignal.timeout(8_000),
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
      storeName?: string;
    },
  ): Promise<MpCheckoutProResult> {
    const payload = {
      items: params.items.map((i) => ({
        title: i.title,
        unit_price: i.unitPrice / 100,
        quantity: i.quantity,
        currency_id: 'BRL',
      })),
      payer: { email: params.customerEmail || 'cliente@floruna.com.br' },
      external_reference: params.orderId,
      back_urls: params.backUrls,
      auto_return: 'approved',
      // O descritor é o que o comprador lê na fatura do cartão, e cada loja
      // cobra com o PRÓPRIO token do Mercado Pago: uma marca fixa aqui põe o
      // nome de outra floricultura no extrato do cliente. Limite do MP: 22.
      statement_descriptor: (params.storeName ?? FALLBACK_STORE_NAME).slice(0, 22),
    };

    const res = await fetch(`${this.baseUrl}/checkout/preferences`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8_000),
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
      signal: AbortSignal.timeout(8_000),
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
      transactionAmount: Math.round((data.transaction_amount ?? 0) * 100),
    };
  }

  /**
   * Reembolso integral. A chave é estável por pedido: em timeout ou queda
   * entre gateway e banco, repetir a chamada não cria um segundo reembolso.
   */
  async refundPayment(
    accessToken: string,
    paymentId: string,
    idempotencyKey: string,
    expectedAmount: number,
  ): Promise<MpRefundResult> {
    const encodedId = encodeURIComponent(paymentId);
    const res = await fetch(`${this.baseUrl}/v1/payments/${encodedId}/refunds`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
        'X-Idempotency-Key': idempotencyKey,
      },
      signal: AbortSignal.timeout(8_000),
    });
    const data = (await res.json()) as {
      id?: number | string;
      status?: string;
      amount?: number;
      error?: string;
      message?: string;
      cause?: { code?: number | string; description?: string }[];
    };

    if (!res.ok) {
      const codes = (data.cause ?? []).map((cause) => String(cause.code));
      const alreadyRefunded =
        codes.includes('4296') ||
        /already.refunded|charge-already-refunded/i.test(
          `${data.error ?? ''} ${data.message ?? ''}`,
        );
      if (alreadyRefunded) {
        return this.findConfirmedFullRefund(
          accessToken,
          paymentId,
          expectedAmount,
        );
      }
      throw new Error(
        data.message ??
          data.error ??
          data.cause?.[0]?.description ??
          'Mercado Pago recusou o reembolso.',
      );
    }

    return this.assertRefundResult(data, expectedAmount);
  }

  /**
   * Reembolso PARCIAL: envia `{ amount }` no corpo (sem corpo, o MP faz
   * reembolso integral). Operador-iniciado e síncrono — diferente da saga de
   * cancelamento, aqui o erro sobe direto para quem clicou, que reavalia e
   * tenta de novo. Não há caminho de auto-recuperação de "já reembolsado"
   * (4296) porque parciais podem legitimamente se repetir com valores diferentes.
   */
  async refundPaymentPartial(
    accessToken: string,
    paymentId: string,
    amount: number,
    idempotencyKey: string,
  ): Promise<MpRefundResult> {
    const encodedId = encodeURIComponent(paymentId);
    const res = await fetch(`${this.baseUrl}/v1/payments/${encodedId}/refunds`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
        'X-Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify({ amount: amount / 100 }),
      signal: AbortSignal.timeout(8_000),
    });
    const data = (await res.json()) as {
      id?: number | string;
      status?: string;
      amount?: number;
      error?: string;
      message?: string;
      cause?: { code?: number | string; description?: string }[];
    };
    if (!res.ok) {
      throw new Error(
        data.message ??
          data.error ??
          data.cause?.[0]?.description ??
          'Mercado Pago recusou o reembolso parcial.',
      );
    }
    return this.assertRefundResult(data, amount);
  }

  private async findConfirmedFullRefund(
    accessToken: string,
    paymentId: string,
    expectedAmount: number,
  ): Promise<MpRefundResult> {
    const encodedId = encodeURIComponent(paymentId);
    const res = await fetch(`${this.baseUrl}/v1/payments/${encodedId}/refunds`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(8_000),
    });
    const data = (await res.json()) as
      | {
          id?: number | string;
          status?: string;
          amount?: number;
          error?: string;
          message?: string;
        }[]
      | { error?: string; message?: string };
    if (!res.ok || !Array.isArray(data)) {
      const error = Array.isArray(data) ? undefined : data;
      throw new Error(
        error?.message ??
          error?.error ??
          'Não foi possível confirmar o reembolso já existente.',
      );
    }

    const approved = data.filter((refund) => refund.status === 'approved');
    const refundedAmount = approved.reduce(
      (sum, refund) => sum + Math.round((refund.amount ?? 0) * 100),
      0,
    );
    if (refundedAmount !== expectedAmount || approved.length === 0) {
      throw new Error('O valor reembolsado no Mercado Pago é divergente.');
    }
    return {
      refundId: String(approved[approved.length - 1].id ?? ''),
      status: 'approved',
      amount: refundedAmount,
    };
  }

  private assertRefundResult(
    data: { id?: number | string; status?: string; amount?: number },
    expectedAmount: number,
  ): MpRefundResult {
    const amount = Math.round((data.amount ?? 0) * 100);
    if (data.status !== 'approved') {
      throw new Error(
        `Reembolso ainda não foi aprovado (status: ${data.status ?? 'desconhecido'}).`,
      );
    }
    if (amount !== expectedAmount) {
      throw new Error('O valor reembolsado no Mercado Pago é divergente.');
    }
    if (data.id == null) {
      throw new Error('Mercado Pago não retornou o ID do reembolso.');
    }
    return {
      refundId: String(data.id),
      status: data.status,
      amount,
    };
  }
}
