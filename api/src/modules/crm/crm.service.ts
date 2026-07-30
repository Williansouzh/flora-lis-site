import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Order, OrderDocument } from '../orders/schemas/order.schema';
import { CreateReminderDto } from './dto/reminder.dto';
import { CustomerReminder, CustomerReminderDocument } from './schemas/customer-reminder.schema';

@Injectable()
export class CrmService {
  constructor(
    @InjectModel(CustomerReminder.name) private readonly reminders: Model<CustomerReminderDocument>,
    @InjectModel(Order.name) private readonly orders: Model<OrderDocument>,
  ) {}

  async dashboard() {
    const [contacts, reminders] = await Promise.all([
      this.orders.aggregate([
        { $match: { customerEmail: { $nin: ['', null] }, paymentStatus: 'approved' } },
        { $group: {
          _id: { $toLower: '$customerEmail' },
          name: { $last: '$customerName' },
          phone: { $last: '$customerPhone' },
          orders: { $sum: 1 },
          lifetimeValue: { $sum: '$total' },
          lastOrderAt: { $max: '$createdAt' },
        } },
        { $sort: { lifetimeValue: -1 } },
        { $limit: 200 },
      ]).exec(),
      this.reminders.find({ active: true }).sort({ nextDate: 1 }).limit(100).exec(),
    ]);
    return {
      contacts: contacts.map((item) => ({
        email: item._id,
        name: item.name,
        phone: item.phone,
        orders: item.orders,
        lifetimeValue: item.lifetimeValue,
        lastOrderAt: item.lastOrderAt,
      })),
      reminders,
    };
  }

  create(dto: CreateReminderDto) {
    return this.reminders.create({
      ...dto,
      customerEmail: dto.customerEmail.toLowerCase().trim(),
      nextDate: new Date(dto.nextDate),
      yearly: dto.yearly ?? true,
    });
  }

  async complete(id: string) {
    const reminder = await this.reminders.findById(id).exec();
    if (!reminder) throw new NotFoundException('Lembrete não encontrado.');
    if (reminder.yearly) {
      const next = new Date(reminder.nextDate);
      next.setFullYear(Math.max(next.getFullYear() + 1, new Date().getFullYear() + 1));
      reminder.nextDate = next;
    } else {
      reminder.active = false;
    }
    return reminder.save();
  }
}
