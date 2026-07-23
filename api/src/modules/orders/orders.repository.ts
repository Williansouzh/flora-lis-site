import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, FilterQuery, Model, Types } from 'mongoose';
import { Order, OrderDocument, OrderStatus } from './schemas/order.schema';

/** Escapa caracteres especiais para uso seguro em RegExp. */
function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

@Injectable()
export class OrdersRepository {
  constructor(
    @InjectModel(Order.name) private readonly model: Model<OrderDocument>,
  ) {}

  async create(
    data: Partial<Order>,
    session?: ClientSession,
  ): Promise<OrderDocument> {
    // `create` com sessão exige a forma de array — a sobrecarga de documento
    // único do Mongoose ignora o segundo argumento.
    const [order] = await this.model.create([data], { session });
    return order;
  }

  findAll(): Promise<OrderDocument[]> {
    return this.model.find().sort({ createdAt: -1 }).exec();
  }

  /** Filtros da listagem admin de pedidos. */
  async findAllPaginated(
    filter: {
      page?: number;
      limit?: number;
      status?: OrderStatus;
      search?: string;
      minTotal?: number;
      maxTotal?: number;
    },
  ): Promise<{ items: OrderDocument[]; total: number }> {
    const { page = 1, limit = 20, status, search, minTotal, maxTotal } = filter;
    const query: FilterQuery<OrderDocument> = {};
    if (status) query.status = status;
    if (search?.trim()) {
      const rx = new RegExp(escapeRegex(search.trim()), 'i');
      query.$or = [{ customerName: rx }, { customerPhone: rx }];
    }
    if (minTotal != null || maxTotal != null) {
      query.total = {};
      if (minTotal != null) query.total.$gte = minTotal;
      if (maxTotal != null) query.total.$lte = maxTotal;
    }

    const [items, total] = await Promise.all([
      this.model
        .find(query)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .exec(),
      this.model.countDocuments(query),
    ]);
    return { items, total };
  }

  findById(id: string): Promise<OrderDocument | null> {
    return this.model.findById(id).exec();
  }

  findByCustomer(customerId: string): Promise<OrderDocument[]> {
    return this.model
      .find({ customerId: new Types.ObjectId(customerId) })
      .sort({ createdAt: -1 })
      .exec();
  }

  updateStatus(id: string, status: OrderStatus): Promise<OrderDocument | null> {
    return this.model
      .findByIdAndUpdate(id, { status }, { new: true })
      .exec();
  }

  findByGatewayPaymentId(gatewayPaymentId: string): Promise<OrderDocument | null> {
    return this.model.findOne({ gatewayPaymentId }).exec();
  }

  /** Busca pelo token público — é o `external_reference` enviado ao gateway. */
  findByAccessToken(accessToken: string): Promise<OrderDocument | null> {
    return this.model.findOne({ accessToken }).exec();
  }

  updateGatewayPaymentId(id: string, gatewayPaymentId: string): Promise<OrderDocument | null> {
    return this.model
      .findByIdAndUpdate(id, { gatewayPaymentId }, { new: true })
      .exec();
  }
}
