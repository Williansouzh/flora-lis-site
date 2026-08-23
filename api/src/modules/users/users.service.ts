import { Injectable } from '@nestjs/common';
import type { Locale } from 'src/common/i18n/locales';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { SAFETY_LIST_LIMIT } from 'src/common/collection-limits';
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

  /** Busca explícita usada pelo JWT, sem depender do host da request. */
  findForSession(
    id: string,
    tenantId: string | undefined,
  ): Promise<AdminUserDocument | null> {
    if (!Types.ObjectId.isValid(id) || !tenantId || !Types.ObjectId.isValid(tenantId)) {
      return Promise.resolve(null);
    }
    return this.model
      .findOne({
        _id: new Types.ObjectId(id),
        tenantId: new Types.ObjectId(tenantId),
      })
      .setOptions({ skipTenantScope: true })
      .exec();
  }

  create(data: {
    name: string;
    email: string;
    passwordHash: string;
    role: AdminRole;
  }): Promise<AdminUserDocument> {
    return this.model.create(data);
  }

  // ——— Equipe da loja (queries tenant-escopadas pelo contexto) ———

  /** Admins da loja atual. Superadmins (plataforma) ficam de fora da lista. */
  findAllInTenant(): Promise<AdminUserDocument[]> {
    return this.model
      .find({ role: { $ne: 'superadmin' } })
      .sort({ createdAt: 1 })
      .limit(SAFETY_LIST_LIMIT)
      .exec();
  }

  /** Quantos donos (master) a loja tem — protege o "último master". */
  countMasters(): Promise<number> {
    return this.model.countDocuments({ role: 'master' }).exec();
  }

  countInTenant(): Promise<number> {
    return this.model.countDocuments({ role: { $ne: 'superadmin' } }).exec();
  }

  /**
   * Idioma do painel. NÃO incrementa `sessionVersion`: trocar de idioma não é
   * evento de segurança, e revogar os tokens de todas as abas por causa disso
   * derrubaria a sessão do operador no meio do trabalho. O token novo sai na
   * mesma resposta, com o idioma atualizado.
   */
  updateLocale(id: string, locale: Locale | null): Promise<AdminUserDocument | null> {
    return this.model
      .findByIdAndUpdate(id, { $set: { locale } }, { new: true })
      .exec();
  }

  updatePasswordHash(id: string, passwordHash: string): Promise<AdminUserDocument | null> {
    return this.model
      .findByIdAndUpdate(
        id,
        {
          $set: { passwordHash },
          $inc: { sessionVersion: 1 },
        },
        { new: true },
      )
      .exec();
  }

  updateRole(id: string, role: AdminRole): Promise<AdminUserDocument | null> {
    return this.model
      .findByIdAndUpdate(
        id,
        { $set: { role }, $inc: { sessionVersion: 1 } },
        { new: true },
      )
      .exec();
  }

  async revokeSessions(id: string): Promise<boolean> {
    const result = await this.model
      .updateOne({ _id: new Types.ObjectId(id) }, { $inc: { sessionVersion: 1 } })
      .exec();
    return result.matchedCount > 0;
  }

  async delete(id: string): Promise<boolean> {
    const res = await this.model.findByIdAndDelete(id).exec();
    return res !== null;
  }

  // ——— Gestão de plataforma (superadmin) ———
  // `skipTenantScope` + tenantId explícito: o superadmin opera fora do
  // contexto da loja alvo, então o escopo automático não se aplica.

  /** Admins de uma loja específica — painel de plataforma. */
  findAllByTenant(tenantId: string): Promise<AdminUserDocument[]> {
    return this.model
      .find({ tenantId: new Types.ObjectId(tenantId) })
      .setOptions({ skipTenantScope: true })
      .sort({ createdAt: 1 })
      .limit(SAFETY_LIST_LIMIT)
      .exec();
  }

  /** Redefine a senha de um admin de qualquer loja — suporte da plataforma. */
  async resetPassword(
    tenantId: string,
    userId: string,
    passwordHash: string,
  ): Promise<boolean> {
    if (!Types.ObjectId.isValid(userId)) return false;
    const res = await this.model
      .updateOne(
        { _id: new Types.ObjectId(userId), tenantId: new Types.ObjectId(tenantId) },
        {
          $set: { passwordHash },
          $inc: { sessionVersion: 1 },
        },
      )
      .setOptions({ skipTenantScope: true })
      .exec();
    return res.matchedCount > 0;
  }
}
