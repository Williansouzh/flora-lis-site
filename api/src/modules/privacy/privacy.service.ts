import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model, Types } from 'mongoose';
import * as bcrypt from 'bcryptjs';
import type { AuthenticatedUser } from 'src/common/roles';
import { TransactionRunner } from 'src/common/transaction.runner';
import { AuditService } from '../audit/audit.service';
import {
  Customer,
  CustomerDocument,
} from '../customers/schemas/customer.schema';
import { Order, OrderDocument } from '../orders/schemas/order.schema';
import {
  Registration,
  RegistrationDocument,
} from '../events/schemas/registration.schema';

/** Estados de fulfillment em que o pedido já não muda mais. */
const TERMINAL_ORDER_STATUSES = ['entregue', 'cancelado'] as const;

const ERASED_NAME = 'Titular removido (LGPD)';

export interface SubjectExport {
  generatedAt: string;
  account: {
    name: string;
    email: string;
    phone: string;
    createdAt: Date | null;
  } | null;
  orders: Array<Record<string, unknown>>;
  eventRegistrations: Array<Record<string, unknown>>;
}

export interface ErasureResult {
  ordersAnonymized: number;
  registrationsDeleted: number;
  accountDeleted: boolean;
}

/**
 * Operações LGPD sobre dados de TITULARES (clientes/compradores) da loja
 * atual. Tudo aqui roda dentro do contexto de tenant — o plugin de escopo
 * garante que uma loja nunca exporta ou apaga dados de outra.
 *
 * Princípios:
 *  - Exportação devolve exatamente o que está vinculado à identidade
 *    informada (conta, e-mail e/ou telefone) — nada de busca fuzzy.
 *  - Exclusão ANONIMIZA pedidos (obrigação fiscal/contábil mantém o registro
 *    financeiro) e APAGA conta e inscrições em eventos.
 *  - Avaliações não guardam e-mail/telefone (apenas nome exibido), então não
 *    são associáveis com segurança a um titular; ficam fora do fluxo
 *    automático e são tratadas via moderação manual.
 *  - Pedido com fulfillment em aberto bloqueia a exclusão: apagar o endereço
 *    de uma entrega em rota é perder o pedido, não atender a LGPD.
 */
@Injectable()
export class PrivacyService {
  constructor(
    @InjectModel(Customer.name)
    private readonly customers: Model<CustomerDocument>,
    @InjectModel(Order.name)
    private readonly orders: Model<OrderDocument>,
    @InjectModel(Registration.name)
    private readonly registrations: Model<RegistrationDocument>,
    private readonly audit: AuditService,
    private readonly tx: TransactionRunner,
  ) {}

  // ——— Exportação ———

  /** Exportação self-service do cliente autenticado. */
  async exportCustomer(
    customerId: string,
    actor: AuthenticatedUser,
    ip?: string,
  ): Promise<SubjectExport> {
    const customer = await this.customers.findById(customerId).lean().exec();
    if (!customer) throw new NotFoundException('Cliente não encontrado.');

    const result = await this.buildExport(
      {
        account: customer,
        orderFilter: this.customerOrderFilter(customerId, customer.email),
        email: customer.email,
        phone: customer.phone || undefined,
      },
    );
    await this.audit.record({
      action: 'lgpd.export',
      actor,
      ip,
      entity: 'customer',
      entityId: customerId,
      summary: 'Exportação de dados solicitada pelo titular.',
    });
    return result;
  }

  /** Exportação por contato (titular convidado), executada pelo lojista. */
  async exportSubject(
    contact: { email?: string; phone?: string },
    actor: AuthenticatedUser,
    ip?: string,
  ): Promise<SubjectExport> {
    const { email, phone } = this.normalizeContact(contact);
    const account = email
      ? await this.customers.findOne({ email }).lean().exec()
      : null;

    const result = await this.buildExport({
      account,
      orderFilter: this.guestOrderFilter(email, phone),
      email,
      phone,
    });
    await this.audit.record({
      action: 'lgpd.export',
      actor,
      ip,
      entity: 'subject',
      entityId: account ? String(account._id) : '',
      summary: 'Exportação de dados de titular executada pelo painel.',
    });
    return result;
  }

  // ——— Exclusão / anonimização ———

  /** Exclusão self-service: confirma a senha e apaga a conta do cliente. */
  async eraseCustomer(
    customerId: string,
    password: string,
    actor: AuthenticatedUser,
    ip?: string,
  ): Promise<ErasureResult> {
    const customer = await this.customers.findById(customerId).exec();
    if (!customer) throw new NotFoundException('Cliente não encontrado.');
    const passwordOk = await bcrypt.compare(password, customer.passwordHash);
    if (!passwordOk) throw new UnauthorizedException('Senha incorreta.');

    const orderFilter = this.customerOrderFilter(customerId, customer.email);
    const { ordersAnonymized, registrationsDeleted } = await this.tx.run(
      async (session) => {
        await this.assertNoOpenOrders(orderFilter, session);
        const anonymized = await this.anonymizeOrders(orderFilter, session);
        const deleted = await this.deleteRegistrations(
          customer.email,
          customer.phone || undefined,
          session,
        );
        await this.customers
          .deleteOne({ _id: customer._id }, { session })
          .exec();
        return {
          ordersAnonymized: anonymized,
          registrationsDeleted: deleted,
        };
      },
    );

    await this.audit.record({
      action: 'lgpd.erase',
      actor,
      ip,
      entity: 'customer',
      entityId: customerId,
      summary:
        `Conta excluída a pedido do titular; ${ordersAnonymized} pedido(s) ` +
        `anonimizado(s), ${registrationsDeleted} inscrição(ões) removida(s).`,
    });
    return { ordersAnonymized, registrationsDeleted, accountDeleted: true };
  }

  /** Exclusão por contato (titular convidado), executada pelo lojista. */
  async eraseSubject(
    contact: { email?: string; phone?: string },
    actor: AuthenticatedUser,
    ip?: string,
  ): Promise<ErasureResult> {
    const { email, phone } = this.normalizeContact(contact);
    const account = email
      ? await this.customers.findOne({ email }).exec()
      : null;

    const orderFilter = account
      ? this.customerOrderFilter(String(account._id), account.email)
      : this.guestOrderFilter(email, phone);
    const { ordersAnonymized, registrationsDeleted } = await this.tx.run(
      async (session) => {
        await this.assertNoOpenOrders(orderFilter, session);
        const anonymized = await this.anonymizeOrders(orderFilter, session);
        const deleted = await this.deleteRegistrations(email, phone, session);
        if (account) {
          await this.customers
            .deleteOne({ _id: account._id }, { session })
            .exec();
        }
        return {
          ordersAnonymized: anonymized,
          registrationsDeleted: deleted,
        };
      },
    );

    await this.audit.record({
      action: 'lgpd.erase',
      actor,
      ip,
      entity: 'subject',
      entityId: account ? String(account._id) : '',
      summary:
        `Titular anonimizado pelo painel; ${ordersAnonymized} pedido(s) ` +
        `anonimizado(s), ${registrationsDeleted} inscrição(ões) removida(s), ` +
        `conta ${account ? 'excluída' : 'inexistente'}.`,
    });
    return {
      ordersAnonymized,
      registrationsDeleted,
      accountDeleted: Boolean(account),
    };
  }

  // ——— Internos ———

  private normalizeContact(contact: { email?: string; phone?: string }): {
    email?: string;
    phone?: string;
  } {
    const email = contact.email?.toLowerCase().trim() || undefined;
    const phone = contact.phone?.trim() || undefined;
    if (!email && !phone) {
      throw new BadRequestException(
        'Informe o e-mail e/ou o telefone do titular.',
      );
    }
    return { email, phone };
  }

  /** Pedidos da conta + pedidos convidados feitos com o mesmo e-mail. */
  private customerOrderFilter(
    customerId: string,
    email: string,
  ): Record<string, unknown> {
    return {
      $or: [
        { customerId: new Types.ObjectId(customerId) },
        { customerEmail: email },
      ],
    };
  }

  private guestOrderFilter(
    email?: string,
    phone?: string,
  ): Record<string, unknown> {
    const clauses: Record<string, unknown>[] = [];
    if (email) clauses.push({ customerEmail: email });
    if (phone) clauses.push({ customerPhone: phone });
    return { $or: clauses };
  }

  private async assertNoOpenOrders(
    orderFilter: Record<string, unknown>,
    session?: ClientSession,
  ): Promise<void> {
    const query = this.orders.countDocuments({
      ...orderFilter,
      status: { $nin: [...TERMINAL_ORDER_STATUSES] },
    });
    if (session) query.session(session);
    const open = await query.exec();
    if (open > 0) {
      throw new ConflictException(
        `Existe(m) ${open} pedido(s) em andamento. Conclua ou cancele antes ` +
          'de excluir os dados — apagar o endereço de uma entrega em curso ' +
          'perderia o pedido.',
      );
    }
  }

  /**
   * Remove PII dos pedidos preservando o registro financeiro (itens, valores,
   * status, trilha de pagamento). `updateMany` não dispara validação de
   * documento — necessário porque o endereço fica null em pedidos de entrega.
   */
  private async anonymizeOrders(
    orderFilter: Record<string, unknown>,
    session?: ClientSession,
  ): Promise<number> {
    const result = await this.orders.updateMany(orderFilter, {
      $set: {
        customerName: ERASED_NAME,
        customerPhone: '',
        customerEmail: null,
        address: null,
        giftCard: null,
        customerId: null,
        privacyErasedAt: new Date(),
      },
    }, { session });
    return result.modifiedCount;
  }

  private async deleteRegistrations(
    email?: string,
    phone?: string,
    session?: ClientSession,
  ): Promise<number> {
    const clauses: Record<string, unknown>[] = [];
    if (email) clauses.push({ email });
    if (phone) clauses.push({ phone });
    if (clauses.length === 0) return 0;
    const result = await this.registrations.deleteMany(
      { $or: clauses },
      { session },
    );
    return result.deletedCount;
  }

  private async buildExport(input: {
    account: {
      _id?: unknown;
      name?: string;
      email?: string;
      phone?: string;
      createdAt?: Date;
    } | null;
    orderFilter: Record<string, unknown>;
    email?: string;
    phone?: string;
  }): Promise<SubjectExport> {
    const orderDocs = await this.orders
      .find(input.orderFilter)
      .sort({ createdAt: -1 })
      .limit(1000)
      .lean()
      .exec();

    const registrationClauses: Record<string, unknown>[] = [];
    if (input.email) registrationClauses.push({ email: input.email });
    if (input.phone) registrationClauses.push({ phone: input.phone });
    const registrationDocs = registrationClauses.length
      ? await this.registrations
          .find({ $or: registrationClauses })
          .sort({ _id: -1 })
          .limit(1000)
          .lean()
          .exec()
      : [];

    return {
      generatedAt: new Date().toISOString(),
      account: input.account
        ? {
            name: input.account.name ?? '',
            email: input.account.email ?? '',
            phone: input.account.phone ?? '',
            createdAt: input.account.createdAt ?? null,
          }
        : null,
      orders: orderDocs.map((order) => ({
        id: String(order._id),
        createdAt: order.createdAt,
        status: order.status,
        paymentStatus: order.paymentStatus,
        customerName: order.customerName,
        customerPhone: order.customerPhone,
        customerEmail: order.customerEmail,
        deliveryMethod: order.deliveryMethod,
        address: order.address,
        pickupPoint: order.pickupPoint,
        giftCard: order.giftCard,
        deliveryDate: order.deliveryDate,
        deliveryTimeWindow: order.deliveryTimeWindow,
        items: order.items.map((item) => ({
          name: item.name,
          variantLabel: item.variantLabel,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
        })),
        subtotal: order.subtotal,
        discount: order.discount,
        deliveryFee: order.deliveryFee,
        total: order.total,
      })),
      eventRegistrations: registrationDocs.map((registration) => ({
        id: String(registration._id),
        eventId: String(registration.eventId),
        name: registration.name,
        phone: registration.phone,
        email: registration.email,
      })),
    };
  }
}
