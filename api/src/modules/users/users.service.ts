import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  AdminRole,
  AdminUser,
  AdminUserDocument,
} from './schemas/admin-user.schema';

@Injectable()
export class UsersService {
  constructor(
    @InjectModel(AdminUser.name)
    private readonly model: Model<AdminUserDocument>,
  ) {}

  findByEmail(email: string): Promise<AdminUserDocument | null> {
    return this.model.findOne({ email: email.toLowerCase().trim() }).exec();
  }

  findById(id: string): Promise<AdminUserDocument | null> {
    return this.model.findById(id).exec();
  }

  create(data: {
    name: string;
    email: string;
    passwordHash: string;
    role: AdminRole;
  }): Promise<AdminUserDocument> {
    return this.model.create(data);
  }

  count(): Promise<number> {
    return this.model.estimatedDocumentCount().exec();
  }
}
