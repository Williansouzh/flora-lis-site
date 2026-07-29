import { Injectable } from '@nestjs/common';
import { ProductsRepository } from '../products/products.repository';
import { SettingsService } from '../settings/settings.service';
import type { TenantDocument } from './schemas/tenant.schema';

/** Uma exigência do pré-voo — cada uma aponta para onde o lojista a resolve. */
export interface GoLiveItem {
  key: 'identity' | 'product' | 'payment' | 'contact';
  label: string;
  /** O que ainda falta (quando `done: false`) — texto pronto para o painel. */
  hint: string;
  /** Rota do painel que resolve o item. */
  href: string;
  done: boolean;
  /** Se `false`, é recomendação e NÃO bloqueia a publicação. */
  required: boolean;
}

export interface GoLiveStatus {
  /** Vitrine pública já no ar? (loja ativa + publicada) */
  live: boolean;
  goLiveAt: string | null;
  /** Todos os itens obrigatórios cumpridos? (pode publicar) */
  ready: boolean;
  items: GoLiveItem[];
}

/**
 * Pré-voo de go-live: decide, a partir dos DADOS REAIS da loja, se ela está
 * pronta para o cliente. A publicação (`POST /tenants/me/go-live`) só passa
 * quando `ready` — é o que impede uma vitrine "crua" (sem produto, sem como
 * pagar, sem contato) de ir ao ar. O checklist é sempre recomputado, nunca
 * guardado: assim ele não "mente" se o lojista apagar o último produto depois.
 */
@Injectable()
export class GoLiveService {
  constructor(
    private readonly products: ProductsRepository,
    private readonly settings: SettingsService,
  ) {}

  /** Avalia o pré-voo da loja NO contexto de tenant já aberto. */
  async status(tenant: TenantDocument): Promise<GoLiveStatus> {
    const [activeProducts, settings] = await Promise.all([
      this.products.countActive(),
      this.settings.getSettings(),
    ]);

    const hasPayment =
      settings.pixKey.trim().length > 0 ||
      (settings.paymentGateway !== 'none' &&
        settings.mercadoPagoAccessToken.trim().length > 0);

    const items: GoLiveItem[] = [
      {
        key: 'identity',
        label: 'Identidade da loja',
        hint: 'Conclua o assistente de primeiro acesso (nome, cores e capa).',
        href: '/admin/aparencia',
        done: tenant.onboardingCompleted,
        required: true,
      },
      {
        key: 'product',
        label: 'Pelo menos um produto',
        hint: 'Cadastre e ative ao menos um produto para vender.',
        href: '/admin/produtos',
        done: activeProducts > 0,
        required: true,
      },
      {
        key: 'payment',
        label: 'Forma de recebimento',
        hint: 'Configure a chave Pix ou conecte o gateway de pagamento.',
        href: '/admin/configuracoes',
        done: hasPayment,
        required: true,
      },
      {
        key: 'contact',
        label: 'Contato (WhatsApp)',
        hint: 'Informe o WhatsApp da loja para o cliente falar com você.',
        href: '/admin/configuracoes',
        done: settings.whatsappNumber.trim().length > 0,
        // Recomendado, não bloqueante: dá para vender só com Pix + e-mail.
        required: false,
      },
    ];

    const ready = items.every((item) => !item.required || item.done);

    return {
      live: tenant.isLive,
      goLiveAt: tenant.goLiveAt ? tenant.goLiveAt.toISOString() : null,
      ready,
      items,
    };
  }
}
