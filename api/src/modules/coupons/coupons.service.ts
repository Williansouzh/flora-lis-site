import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model, Types } from 'mongoose';
import { SAFETY_LIST_LIMIT } from 'src/common/collection-limits';
import { ApiEntity, toApiEntity } from 'src/common/schema.helpers';
import type { PriceAdjustment } from '../pricing/pricing.contracts';
import { PricingService } from '../pricing/pricing.service';
import { couponPromotionPolicy } from './coupon-pricing.adapter';
import { Coupon, CouponDocument } from './schemas/coupon.schema';
import {
  CouponRedemption,
  CouponRedemptionDocument,
} from './schemas/coupon-redemption.schema';
import { CreateCouponDto, UpdateCouponDto } from './dto/create-coupon.dto';
import {
  conflict,
  invalid,
  notFound,
} from 'src/common/errors/domain.exception';

export interface CouponValidation {
  coupon: CouponDocument;
  pricingVersion: 'price-quote/v1';
  adjustments: PriceAdjustment[];
  /** Desconto calculado em centavos para o subtotal informado. */
  discountAmount: number;
  /** `true` quando o cupom zera o frete em vez de descontar a mercadoria. */
  freeShipping: boolean;
}

function normalizeEmail(email?: string | null): string {
  return (email ?? '').trim().toLowerCase();
}

@Injectable()
export class CouponsService {
  constructor(
    @InjectModel(Coupon.name) private readonly model: Model<CouponDocument>,
    @InjectModel(CouponRedemption.name)
    private readonly redemptions: Model<CouponRedemptionDocument>,
    private readonly pricing: PricingService,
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
    if (!coupon) throw notFound('COUPON_NOT_FOUND', 'Cupom não encontrado.');
    return coupon;
  }

  async create(dto: CreateCouponDto): Promise<CouponDocument> {
    const existing = await this.model.findOne({ code: dto.code.toUpperCase() });
    if (existing) {
      throw conflict('COUPON_CODE_TAKEN', `Cupom "${dto.code}" já existe.`, {
        code: dto.code,
      });
    }

    if (dto.type === 'percent' && dto.value > 100) {
      throw invalid(
        'COUPON_PERCENT_OUT_OF_RANGE',
        'O desconto percentual não pode exceder 100%.',
      );
    }

    return this.model.create({
      ...dto,
      code: dto.code.toUpperCase(),
      expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
      maxUses: dto.maxUses ?? null,
      perCustomerLimit: dto.perCustomerLimit ?? null,
      minOrder: dto.minOrder ?? 0,
      targetEmail: normalizeEmail(dto.targetEmail),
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
    if (!coupon) throw notFound('COUPON_NOT_FOUND', 'Cupom não encontrado.');
    return coupon;
  }

  async remove(id: string): Promise<void> {
    const result = await this.model.findByIdAndDelete(id).exec();
    if (!result) throw notFound('COUPON_NOT_FOUND', 'Cupom não encontrado.');
  }

  /**
   * Valida o cupom para um subtotal de pedido.
   * Não incrementa o `usedCount` — isso é feito em `claimUsage()`.
   *
   * `email` é opcional só para não quebrar chamadores antigos; sem ele, cupom
   * pessoal e limite por cliente NÃO têm como ser verificados, e por isso
   * recusam o uso em vez de deixarem passar.
   */
  async validate(
    code: string,
    subtotal: number,
    email?: string | null,
  ): Promise<CouponValidation> {
    if (!Number.isSafeInteger(subtotal) || subtotal < 0) {
      throw invalid('COUPON_SUBTOTAL_INVALID', 'Subtotal inválido.');
    }
    const coupon = await this.model
      .findOne({ code: code.toUpperCase(), isActive: true })
      .exec();
    if (!coupon) throw invalid('COUPON_INVALID', 'Cupom inválido ou inativo.');
    if (coupon.expiresAt && coupon.expiresAt < new Date()) {
      throw invalid('COUPON_EXPIRED', 'Cupom expirado.', {
        expiresAt: coupon.expiresAt.toISOString(),
      });
    }
    if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) {
      throw invalid('COUPON_EXHAUSTED', 'Cupom esgotado.');
    }
    if (subtotal < coupon.minOrder) {
      /*
       * `minOrderCents` vai CRU nos params. Formatar aqui prenderia o valor à
       * moeda e ao locale do servidor; o frontend, que conhece os dois eixos,
       * o exibe na moeda da loja com o agrupamento do leitor. A mensagem
       * abaixo segue formatada só para diagnóstico e log.
       */
      throw invalid(
        'COUPON_MIN_ORDER_NOT_MET',
        `Pedido mínimo para este cupom: ${(coupon.minOrder / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}.`,
        { minOrderCents: coupon.minOrder },
      );
    }

    const buyer = normalizeEmail(email);
    if (coupon.targetEmail && coupon.targetEmail !== buyer) {
      /*
       * Mensagem E CÓDIGO propositalmente idênticos aos de cupom inexistente.
       * Dizer "este cupom é de outra pessoa" confirmaria que o código existe —
       * e um código semântico distinto (COUPON_NOT_YOURS) vazaria exatamente
       * o que a mensagem genérica esconde. O contrato não pode ser mais
       * indiscreto que a prosa.
       */
      throw invalid('COUPON_INVALID', 'Cupom inválido ou inativo.');
    }
    if (coupon.perCustomerLimit !== null) {
      if (!buyer) {
        throw invalid(
          'COUPON_EMAIL_REQUIRED',
          'Informe o e-mail para usar este cupom.',
        );
      }
      const used = await this.redemptions.countDocuments({
        couponId: coupon._id,
        email: buyer,
      });
      if (used >= coupon.perCustomerLimit) {
        throw invalid('COUPON_ALREADY_USED', 'Você já usou este cupom.', {
          limit: coupon.perCustomerLimit,
        });
      }
    }

    const quote = this.pricing.quote({
      lines: [{
        lineId: 'coupon-validation',
        productId: 'coupon-validation',
        variantId: null,
        quantity: 1,
        listUnitPrice: subtotal,
        unitPrice: subtotal,
      }],
      promotions: [couponPromotionPolicy(coupon)],
    });
    const adjustments = quote.adjustments.filter(
      (adjustment) => adjustment.source === 'coupon',
    );
    return {
      coupon,
      pricingVersion: quote.pricingVersion,
      adjustments,
      discountAmount: adjustments
        .filter((adjustment) => adjustment.target === 'merchandise')
        .reduce((sum, adjustment) => sum + adjustment.amount, 0),
      freeShipping: adjustments.some(
        (adjustment) => adjustment.kind === 'free_shipping',
      ),
    };
  }

  /**
   * Reserva um uso atomicamente. A condição e o incremento são uma única
   * escrita, portanto duas compras disputando a última utilização não passam
   * juntas. Deve ser chamada dentro da transação do checkout.
   *
   * O registro de resgate vai junto, na mesma sessão: é ele que sustenta o
   * limite por cliente e a medição de receita do cupom.
   */
  async claimUsage(
    id: string,
    session?: ClientSession,
    redemption?: {
      code: string;
      email?: string | null;
      orderId: string;
      discount: number;
      orderTotal: number;
    },
  ): Promise<boolean> {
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
    if (result.modifiedCount !== 1) return false;

    if (redemption) {
      await this.redemptions.create(
        [
          {
            couponId: new Types.ObjectId(id),
            code: redemption.code.toUpperCase(),
            email: normalizeEmail(redemption.email),
            orderId: redemption.orderId,
            discount: Math.max(0, Math.round(redemption.discount)),
            orderTotal: Math.max(0, Math.round(redemption.orderTotal)),
          },
        ],
        { session },
      );
    }
    return true;
  }

  /**
   * Desempenho de um cupom: quantas vezes foi usado e quanta receita passou
   * por ele. É o número que decide se a regra automática vale o desconto.
   */
  async performance(id: string): Promise<{
    uses: number;
    revenue: number;
    discountGiven: number;
    uniqueCustomers: number;
  }> {
    const couponId = new Types.ObjectId(id);
    const [row] = await this.redemptions.aggregate<{
      uses: number;
      revenue: number;
      discountGiven: number;
      customers: string[];
    }>([
      { $match: { couponId } },
      {
        $group: {
          _id: null,
          uses: { $sum: 1 },
          revenue: { $sum: '$orderTotal' },
          discountGiven: { $sum: '$discount' },
          customers: { $addToSet: '$email' },
        },
      },
    ]);
    return {
      uses: row?.uses ?? 0,
      revenue: row?.revenue ?? 0,
      discountGiven: row?.discountGiven ?? 0,
      uniqueCustomers: row?.customers?.filter(Boolean).length ?? 0,
    };
  }

  /**
   * Cupom pessoal já emitido para este e-mail por uma regra automática e
   * ainda válido. Evita gerar um código novo a cada tick do cron.
   */
  findLivePersonalCoupon(
    email: string,
    ruleType: string,
  ): Promise<CouponDocument | null> {
    return this.model
      .findOne({
        targetEmail: normalizeEmail(email),
        ruleType,
        isActive: true,
        $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
      })
      .sort({ createdAt: -1 })
      .exec();
  }

  /** Cria um cupom sem passar pelo DTO do painel (uso das regras automáticas). */
  createRaw(data: Partial<Coupon>): Promise<CouponDocument> {
    return this.model.create({
      ...data,
      code: (data.code ?? '').toUpperCase(),
      targetEmail: normalizeEmail(data.targetEmail),
    });
  }
}
