import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Order, OrderDocument } from '../orders/schemas/order.schema';
import { Product, ProductDocument } from '../products/schemas/product.schema';
import { OutboxRepository } from '../outbox/outbox.repository';
import { FiscalProfileService } from './fiscal-profile.service';
import { FiscalProviderService } from './fiscal-provider.service';

@Injectable()
export class FiscalService {
  constructor(
    @InjectModel(Order.name) private readonly orders: Model<OrderDocument>,
    @InjectModel(Product.name) private readonly products: Model<ProductDocument>,
    private readonly profiles: FiscalProfileService,
    private readonly provider: FiscalProviderService,
    private readonly outbox: OutboxRepository,
  ) {}

  async request(orderId: string, requestedDocType?: 'nfce' | 'nfe', buyerCnpj = '') {
    const profile = await this.profiles.operational();
    if (!profile) return false;
    const docType = requestedDocType ?? profile.docTypeDefault;
    const order = await this.orders.findById(orderId).exec();
    if (!order || order.paymentStatus !== 'approved') return false;
    if (order.fiscal?.status === 'autorizada' || order.fiscal?.status === 'pendente') return false;
    order.fiscal = {
      ...order.fiscal,
      docType,
      buyerCnpj,
      status: 'pendente',
      requestedAt: new Date(),
      lastError: '',
    };
    await order.save();
    const deduplicationKey = `fiscal.emit:${order.id}:${docType}`;
    await this.outbox.enqueue({
      type: 'fiscal.emit',
      aggregateId: order.id,
      deduplicationKey,
      payload: { docType },
    }).catch((error: unknown) => {
      if (!String(error).includes('E11000')) throw error;
      return this.outbox.requeue(deduplicationKey);
    });
    return true;
  }

  async emit(order: OrderDocument) {
    const profile = await this.profiles.operational();
    if (!profile) throw new Error('Perfil fiscal não está habilitado para transmissão.');
    const readiness = await this.profiles.validateReadiness(profile);
    if (readiness.length) throw new Error(`Perfil fiscal inválido: ${readiness.join('; ')}`);
    const products = await this.products.find({ _id: { $in: order.items.map((i) => i.productId) } }).exec();
    const byId = new Map(products.map((p) => [p.id, p]));
    const items = order.items.map((item) => {
      const product = byId.get(item.productId);
      if (!product) throw new Error(`Produto fiscal não encontrado: ${item.name}.`);
      return {
        code: item.productId, description: item.name, quantity: item.quantity,
        unitPrice: item.unitPrice, ncm: product.ncm, cest: product.cest,
        origem: product.origem, cfop: product.cfop, csosn: product.csosn,
        cst: product.cst, unidade: product.unidade,
      };
    });
    try {
      const result = await this.provider.emit({
        idempotencyKey: `order:${order.id}`,
        environment: profile.environment,
        docType: order.fiscal.docType,
        issuer: {
          cnpj: profile.cnpj, razaoSocial: profile.razaoSocial,
          inscricaoEstadual: profile.inscricaoEstadual, regime: profile.regime,
          address: {
            street: profile.street, number: profile.number, complement: profile.complement,
            neighborhood: profile.neighborhood, city: profile.city,
            state: profile.state, zipCode: profile.zipCode,
          },
          certificateA1: this.profiles.decrypt(profile, 'certificateA1'),
          certificatePassword: this.profiles.decrypt(profile, 'certificatePassword'),
          csc: this.profiles.decrypt(profile, 'csc'), cscId: profile.cscId,
        },
        order: {
          id: order.id,
          subtotal: order.subtotal,
          discount: order.discount,
          total: order.total,
          buyerCnpj: order.fiscal.buyerCnpj,
          items,
        },
      });
      if (result.status === 'rejected') throw new Error(result.message || 'Documento rejeitado pelo provedor.');
      if (result.status === 'processing') {
        await this.orders.updateOne({ _id: order.id }, { $set: {
          'fiscal.status': 'pendente', 'fiscal.providerId': result.id,
          'fiscal.lastError': 'Aguardando autorização do provedor.',
        } }).exec();
        throw new Error('FISCAL_PROCESSING');
      }
      await this.orders.updateOne({ _id: order.id }, { $set: {
        'fiscal.status': 'autorizada',
        'fiscal.providerId': result.id, 'fiscal.chave': result.chave ?? '',
        'fiscal.numero': result.numero ?? '', 'fiscal.serie': result.serie ?? '',
        'fiscal.protocolo': result.protocolo ?? '', 'fiscal.danfeUrl': result.danfeUrl ?? '',
        'fiscal.xmlUrl': result.xmlUrl ?? '', 'fiscal.lastError': '',
        'fiscal.authorizedAt': new Date(),
      } }).exec();
    } catch (error) {
      const message = (error instanceof Error ? error.message : 'Falha fiscal').slice(0, 500);
      if (message !== 'FISCAL_PROCESSING') {
        await this.orders.updateOne({ _id: order.id }, { $set: { 'fiscal.status': 'rejeitada', 'fiscal.lastError': message } }).exec();
      }
      throw error;
    }
  }

  async retry(orderId: string) {
    const order = await this.orders.findById(orderId).exec();
    if (!order) throw new BadRequestException('Pedido não encontrado.');
    if (order.paymentStatus !== 'approved') throw new BadRequestException('O pedido ainda não está pago.');
    order.fiscal.status = 'rejeitada';
    await order.save();
    return this.request(orderId, order.fiscal.docType);
  }

  async cancel(orderId: string, reason: string) {
    if (reason.trim().length < 15) throw new BadRequestException('Informe um motivo com ao menos 15 caracteres.');
    const order = await this.orders.findById(orderId).exec();
    if (!order || order.fiscal?.status !== 'autorizada' || !order.fiscal.providerId) {
      throw new BadRequestException('Documento fiscal autorizado não encontrado.');
    }
    if (order.fiscal.authorizedAt && Date.now() - order.fiscal.authorizedAt.getTime() > 30 * 60_000) {
      throw new BadRequestException('A janela de 30 minutos para cancelamento expirou. Consulte o contador.');
    }
    await this.provider.cancel(order.fiscal.providerId, reason.trim());
    await this.orders.updateOne({ _id: orderId }, { $set: { 'fiscal.status': 'cancelada', 'fiscal.lastError': '' } }).exec();
    return true;
  }
}
