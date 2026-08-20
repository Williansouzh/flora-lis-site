import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import type { Capability } from 'src/common/access/capabilities';
import {
  GrantEffect,
  PermissionGrant,
  PermissionGrantDocument,
} from './schemas/permission-grant.schema';

@Injectable()
export class AccessRepository {
  constructor(
    @InjectModel(PermissionGrant.name)
    private readonly model: Model<PermissionGrantDocument>,
  ) {}

  listForUser(userId: string): Promise<PermissionGrantDocument[]> {
    if (!Types.ObjectId.isValid(userId)) return Promise.resolve([]);
    return this.model
      .find({ userId: new Types.ObjectId(userId) })
      .sort({ capability: 1 })
      .exec();
  }

  /** Grava a decisão; decidir de novo sobre a mesma capability sobrescreve. */
  upsert(input: {
    userId: string;
    capability: Capability;
    effect: GrantEffect;
    grantedBy: string | null;
    reason: string;
  }): Promise<PermissionGrantDocument | null> {
    return this.model
      .findOneAndUpdate(
        {
          userId: new Types.ObjectId(input.userId),
          capability: input.capability,
        },
        {
          $set: {
            effect: input.effect,
            grantedBy: input.grantedBy,
            reason: input.reason,
          },
        },
        { new: true, upsert: true },
      )
      .exec();
  }

  /** Remover a decisão devolve a capability ao padrão do papel. */
  async remove(userId: string, capability: Capability): Promise<boolean> {
    if (!Types.ObjectId.isValid(userId)) return false;
    const result = await this.model
      .deleteOne({
        userId: new Types.ObjectId(userId),
        capability,
      })
      .exec();
    return result.deletedCount > 0;
  }

  /** Usado ao remover um membro da equipe: decisão órfã não fica para trás. */
  async removeAllForUser(userId: string): Promise<number> {
    if (!Types.ObjectId.isValid(userId)) return 0;
    const result = await this.model
      .deleteMany({ userId: new Types.ObjectId(userId) })
      .exec();
    return result.deletedCount ?? 0;
  }
}
