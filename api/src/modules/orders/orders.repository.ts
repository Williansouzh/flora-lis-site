import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Order, OrderDocument, OrderStatus } from './schemas/order.schema';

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
}
