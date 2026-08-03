import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, FilterQuery, Model, Types } from 'mongoose';
import { SAFETY_LIST_LIMIT } from 'src/common/collection-limits';
import { ApiEntity, toApiEntity } from 'src/common/schema.helpers';
import { SKIP_TENANT_SCOPE } from 'src/common/tenant-scope.plugin';
import { Order, OrderDocument, OrderStatus } from './schemas/order.schema';

function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Persistência exclusivamente de leitura; nenhuma mutação de pedido vive aqui. */
@Injectable()
export class OrderReadRepository {
  constructor(
    @InjectModel(Order.name) private readonly model: Model<OrderDocument>,
  ) {}

  findAbandonedUnpaid(cutoff: Date): Promise<OrderDocument[]> {
    return this.model
      .find({
        paymentStatus: 'pending',
        recoveryEmailSentAt: null,
        customerEmail: { $nin: [null, ''] },
        createdAt: { $lte: cutoff },
      })
      .sort({ createdAt: 1 })
      .limit(SAFETY_LIST_LIMIT)
      .exec();
  }

  findAll(): Promise<OrderDocument[]> {
    return this.model.find().sort({ createdAt: -1 }).limit(SAFETY_LIST_LIMIT).exec();
  }

  streamForExport(tenantId: string): AsyncIterable<OrderDocument> {
    return this.model
      .find({ tenantId: new Types.ObjectId(tenantId) })
      .setOptions({ [SKIP_TENANT_SCOPE]: true })
      .select(
        [
          'createdAt', 'customerName', 'customerEmail', 'customerPhone',
          'deliveryMethod', 'paymentMethod', 'status', 'subtotal', 'discount',
          'deliveryFee', 'giftCardFee', 'total', 'items.name', 'items.quantity',
        ].join(' '),
      )
      .sort({ createdAt: -1, _id: -1 })
      .cursor();
  }

  async findAllPaginated(filter: {
    page?: number;
    limit?: number;
    status?: OrderStatus;
    search?: string;
    minTotal?: number;
    maxTotal?: number;
  }): Promise<{ items: ApiEntity<Order>[]; total: number }> {
    const { page = 1, limit = 20, status, search, minTotal, maxTotal } = filter;
    const query: FilterQuery<OrderDocument> = {};
    if (status) query.status = status;
    if (search?.trim()) {
      const expression = new RegExp(escapeRegex(search.trim()), 'i');
      query.$or = [{ customerName: expression }, { customerPhone: expression }];
    }
    if (minTotal != null || maxTotal != null) {
      query.total = {};
      if (minTotal != null) query.total.$gte = minTotal;
      if (maxTotal != null) query.total.$lte = maxTotal;
    }

    const [documents, total] = await Promise.all([
      this.model
        .find(query)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      this.model.countDocuments(query),
    ]);
    return { items: documents.map(toApiEntity), total };
  }

  findById(id: string, session?: ClientSession): Promise<OrderDocument | null> {
    return this.model.findById(id).session(session ?? null).exec();
  }

  findByCustomer(customerId: string): Promise<OrderDocument[]> {
    return this.model
      .find({ customerId: new Types.ObjectId(customerId) })
      .sort({ createdAt: -1 })
      .limit(SAFETY_LIST_LIMIT)
      .exec();
  }

  async findByCustomerPaginated(
    customerId: string,
    page = 1,
    limit = 20,
  ): Promise<{ items: ApiEntity<Order>[]; total: number }> {
    const query = { customerId: new Types.ObjectId(customerId) };
    const [documents, total] = await Promise.all([
      this.model
        .find(query)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      this.model.countDocuments(query),
    ]);
    return { items: documents.map(toApiEntity), total };
  }

  findByGatewayPaymentId(gatewayPaymentId: string): Promise<OrderDocument | null> {
    return this.model.findOne({ gatewayPaymentId }).exec();
  }

  findByIdempotencyKey(key: string): Promise<OrderDocument | null> {
    return this.model.findOne({ idempotencyKey: key }).exec();
  }

  findByAccessToken(
    accessToken: string,
    session?: ClientSession,
  ): Promise<OrderDocument | null> {
    return this.model.findOne({ accessToken }).session(session ?? null).exec();
  }
}
