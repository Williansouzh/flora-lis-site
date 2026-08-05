import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { DEFAULT_TIERS } from './loyalty-tiers';
import type { DiscountPolicy } from './loyalty-policy';
import {
  LoyaltyProgram,
  LoyaltyProgramDocument,
} from './schemas/loyalty-program.schema';
import { UpdateLoyaltyProgramDto } from './dto/update-loyalty-program.dto';

/**
 * Configuração do programa por loja. Singleton criado sob demanda, no mesmo
 * padrão de Settings — a loja nunca precisa "criar" o programa, só ligá-lo.
 */
@Injectable()
export class LoyaltyProgramService {
  constructor(
    @InjectModel(LoyaltyProgram.name)
    private readonly model: Model<LoyaltyProgramDocument>,
  ) {}

  /** Documento do programa da loja atual, criando-o com os padrões se faltar. */
  async get(): Promise<LoyaltyProgramDocument> {
    const program = await this.model
      .findOneAndUpdate(
        {},
        { $setOnInsert: { tiers: DEFAULT_TIERS } },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      )
      .exec();
    return program as LoyaltyProgramDocument;
  }

  /**
   * Programa ativo, ou `null` quando desligado. Todo consumidor no caminho do
   * pedido usa este método: um único `if` no chamador em vez de checar
   * `enabled` em cinco lugares e esquecer no sexto.
   */
  async getActive(): Promise<LoyaltyProgramDocument | null> {
    const program = await this.get();
    return program.enabled ? program : null;
  }

  async update(dto: UpdateLoyaltyProgramDto): Promise<LoyaltyProgramDocument> {
    await this.get();
    const updated = await this.model
      .findOneAndUpdate({}, { $set: { ...dto } }, { new: true, runValidators: true })
      .exec();
    return updated as LoyaltyProgramDocument;
  }

  /** Recorta do programa só o que a política de descontos precisa saber. */
  static policyOf(program: LoyaltyProgram): DiscountPolicy {
    return {
      stackingMode: program.couponStackingMode,
      maxTotalDiscountPercent: program.maxTotalDiscountPercent,
      maxCashbackPercentOfOrder: program.maxCashbackPercentOfOrder,
      allowCashbackWithCoupon: program.allowCashbackWithCoupon,
      cashbackMinRedemption: program.cashbackMinRedemption,
    };
  }

  /** Percentual de cashback aplicável a uma categoria (override → padrão). */
  static cashbackPercentFor(
    program: LoyaltyProgram,
    categoryId: string | null,
  ): number {
    if (!categoryId) return program.cashbackPercent;
    const override = program.cashbackByCategory.find(
      (entry) => entry.categoryId === categoryId,
    );
    return override ? override.percent : program.cashbackPercent;
  }

  /** Vencimento de um lote a partir de hoje. `null` quando não expira. */
  static expiryFor(days: number, from = new Date()): Date | null {
    if (!days || days <= 0) return null;
    return new Date(from.getTime() + days * 24 * 60 * 60 * 1000);
  }
}
