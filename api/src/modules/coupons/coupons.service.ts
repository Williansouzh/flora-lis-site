import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model } from 'mongoose';
import { SAFETY_LIST_LIMIT } from 'src/common/collection-limits';
import { ApiEntity, toApiEntity } from 'src/common/schema.helpers';
import { Coupon, CouponDocument } from './schemas/coupon.schema';
import { CreateCouponDto, UpdateCouponDto } from './dto/create-coupon.dto';

export interface CouponValidation {
  coupon: CouponDocument;
  /** Desconto calculado em centavos para o subtotal informado. */
  discountAmount: number;
}

@Injectable()
export class CouponsService {
  constructor(
    @InjectModel(Coupon.name) private readonly model: Model<CouponDocument>,
  ) {}

  findAll(): Promise<CouponDocument[]> {
    return this.model
      .find()
      .sort({ createdAt: -1 })
      .limit(SAFETY_LIST_LIMIT)
      .exec();
  }

  /** Listagem paginada para o painel admin. */
  async findAllPaginated(
    page = 1,
    limit = 20,
  ): Promise<{
    coupons: ApiEntity<Coupon>[];
    total: number;
    page: number;
    limit: number;
    pages: number;
  }> {
    const [documents, total] = await Promise.all([
      this.model
        .find()
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      this.model.countDocuments(),
    ]);
    return {
      coupons: documents.map(toApiEntity),
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    };
  }

  async findById(id: string): Promise<CouponDocument> {
    const coupon = await this.model.findById(id).exec();
    if (!coupon) throw new NotFoundException('Cupom não encontrado.');
    return coupon;
  }

  async create(dto: CreateCouponDto): Promise<CouponDocument> {
    const existing = await this.model.findOne({ code: dto.code.toUpperCase() });
    if (existing) throw new ConflictException(`Cupom "${dto.code}" já existe.`);

    if (dto.type === 'percent' && dto.value > 100) {
      throw new BadRequestException('O desconto percentual não pode exceder 100%.');
    }

    return this.model.create({
      ...dto,
      code: dto.code.toUpperCase(),
      expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
      maxUses: dto.maxUses ?? null,
      minOrder: dto.minOrder ?? 0,
    });
  }

  async update(id: string, dto: UpdateCouponDto): Promise<CouponDocument> {
    const coupon = await this.model.findByIdAndUpdate(
      id,
      {
        ...dto,
        ...(dto.expiresAt !== undefined
          ? { expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null }
          : {}),
      },
      { new: true, runValidators: true },
    ).exec();
    if (!coupon) throw new NotFoundException('Cupom não encontrado.');
    return coupon;
  }

  async remove(id: string): Promise<void> {
    const result = await this.model.findByIdAndDelete(id).exec();
    if (!result) throw new NotFoundException('Cupom não encontrado.');
  }

  /**
   * Valida o cupom para um subtotal de pedido.
   * Não incrementa o `usedCount` — isso é feito em `applyToOrder()`.
   */
  async validate(code: string, subtotal: number): Promise<CouponValidation> {
    const coupon = await this.model.findOne({ code: code.toUpperCase(), isActive: true }).exec();
    if (!coupon) throw new BadRequestException('Cupom inválido ou inativo.');
    if (coupon.expiresAt && coupon.expiresAt < new Date()) {
      throw new BadRequestException('Cupom expirado.');
    }
    if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) {
      throw new BadRequestException('Cupom esgotado.');
    }
    if (subtotal < coupon.minOrder) {
      throw new BadRequestException(
        `Pedido mínimo para este cupom: ${(coupon.minOrder / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}.`,
      );
    }

    const discountAmount =
      coupon.type === 'percent'
        ? Math.round((subtotal * coupon.value) / 100)
        : Math.min(coupon.value, subtotal);

    return { coupon, discountAmount };
  }

  /**
   * Reserva um uso atomicamente. A condição e o incremento são uma única
   * escrita, portanto duas compras disputando a última utilização não passam
   * juntas. Deve ser chamada dentro da transação do checkout.
   */
  async claimUsage(id: string, session?: ClientSession): Promise<boolean> {
    const now = new Date();
    const result = await this.model
      .updateOne(
        {
          _id: id,
          isActive: true,
          $and: [
            {
              $or: [
                { expiresAt: null },
                { expiresAt: { $exists: false } },
                { expiresAt: { $gt: now } },
              ],
            },
            {
              $or: [
                { maxUses: null },
                { maxUses: { $exists: false } },
                { $expr: { $lt: ['$usedCount', '$maxUses'] } },
              ],
            },
          ],
        },
        { $inc: { usedCount: 1 } },
        { session },
      )
      .exec();
    return result.modifiedCount === 1;
  }
}
