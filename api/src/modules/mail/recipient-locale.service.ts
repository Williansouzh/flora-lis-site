import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { isSupportedLocale, type Locale } from 'src/common/i18n/locales';
import {
  Customer,
  CustomerDocument,
} from '../customers/schemas/customer.schema';
import {
  AdminUser,
  AdminUserDocument,
} from '../users/schemas/admin-user.schema';

/**
 * Descobre em que idioma escrever para um endereço de e-mail.
 *
 * Existe porque quem dispara o e-mail quase nunca é quem o lê. O cron de
 * cashback varre contas de fidelidade; o de reativação varre quem sumiu; o
 * outbox despacha horas depois do checkout. Nenhum desses pontos tem sessão,
 * cookie ou `Accept-Language` de quem vai abrir a mensagem — e nenhum deles
 * deveria precisar carregar o cliente inteiro só para saber o idioma.
 *
 * As duas audiências ficam separadas de propósito. O mesmo endereço pode ser
 * dono da loja e cliente dela, e as preferências são independentes: alguém
 * pode operar o painel em inglês e querer receber o recibo em português.
 * Resolver "por e-mail" sem dizer qual audiência escolheria uma das duas por
 * sorteio.
 */
@Injectable()
export class RecipientLocaleService {
  constructor(
    @InjectModel(Customer.name)
    private readonly customers: Model<CustomerDocument>,
    @InjectModel(AdminUser.name)
    private readonly operators: Model<AdminUserDocument>,
  ) {}

  /** Preferência do COMPRADOR. `null` = nunca escolheu. */
  async forCustomer(email: string): Promise<Locale | null> {
    return this.lookup(this.customers, email);
  }

  /** Preferência do LOJISTA que opera o painel. `null` = nunca escolheu. */
  async forOperator(email: string): Promise<Locale | null> {
    return this.lookup(this.operators, email);
  }

  /*
   * Falha em silêncio de propósito. Este método decide um DETALHE de
   * apresentação; se o banco piscar, o e-mail deve sair no idioma da loja e
   * não deixar de sair. O `lean` evita hidratar um documento inteiro para ler
   * um campo.
   */
  private async lookup(
    model: Model<CustomerDocument> | Model<AdminUserDocument>,
    email: string,
  ): Promise<Locale | null> {
    try {
      const found = await (model as Model<CustomerDocument>)
        .findOne({ email: email.toLowerCase().trim() })
        .select('locale')
        .lean()
        .exec();
      return isSupportedLocale(found?.locale) ? found.locale : null;
    } catch {
      return null;
    }
  }
}
