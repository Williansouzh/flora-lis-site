import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import * as bcrypt from 'bcryptjs';
import { Customer, CustomerDocument } from './schemas/customer.schema';
import { RegisterCustomerDto } from './dto/register-customer.dto';

const BCRYPT_ROUNDS = 10;

@Injectable()
export class CustomersService {
  constructor(
    @InjectModel(Customer.name)
    private readonly model: Model<CustomerDocument>,
  ) {}

  findByEmail(email: string): Promise<CustomerDocument | null> {
    return this.model.findOne({ email: email.toLowerCase().trim() }).exec();
  }

  async findById(id: string): Promise<CustomerDocument> {
    const customer = await this.model.findById(id).exec();
    if (!customer) throw new NotFoundException('Cliente não encontrado.');
    return customer;
  }

  async register(dto: RegisterCustomerDto): Promise<CustomerDocument> {
    const existing = await this.findByEmail(dto.email);
    if (existing) {
      throw new ConflictException('Já existe uma conta com este e-mail.');
    }
    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);
    return this.model.create({
      name: dto.name,
      email: dto.email,
      phone: dto.phone ?? '',
      passwordHash,
    });
  }
}
