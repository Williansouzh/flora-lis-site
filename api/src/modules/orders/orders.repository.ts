import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model, Types } from 'mongoose';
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

  create(data: Partial<Order>): Promise<OrderDocument> {
    return this.model.create(data);
  }

  findAll(): Promise<OrderDocument[]> {
    return this.model.find().sort({ createdAt: -1 }).exec();
  }

  /** Página de pedidos com filtro opcional por status e busca por cliente. */
  async findAllPaginated(
    page = 1,
    limit = 20,
    status?: OrderStatus,
    search?: string,
  ): Promise<{ items: OrderDocument[]; total: number }> {
    const query: FilterQuery<OrderDocument> = {};
    if (status) query.status = status;
    if (search?.trim()) {
      const rx = new RegExp(escapeRegex(search.trim()), 'i');
      query.$or = [{ customerName: rx }, { customerPhone: rx }];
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
