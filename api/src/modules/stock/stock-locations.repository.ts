import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model } from 'mongoose';
import {
  DEFAULT_STOCK_LOCATION_CODE,
  StockLocation,
  StockLocationDocument,
} from './schemas/stock-location.schema';

@Injectable()
export class StockLocationsRepository {
  constructor(
    @InjectModel(StockLocation.name)
    private readonly model: Model<StockLocationDocument>,
  ) {}

  findDefault(session?: ClientSession): Promise<StockLocationDocument | null> {
    return this.model
      .findOne({ isDefault: true })
      .session(session ?? null)
      .exec();
  }

  /**
   * Garante o local padrão da loja. Lojas criadas depois do backfill não
   * passaram pela migration; a primeira movimentação materializa o local em
   * vez de falhar.
   */
  async ensureDefault(
    session?: ClientSession,
  ): Promise<StockLocationDocument> {
    const existing = await this.findDefault(session);
    if (existing) return existing;

    try {
      const [created] = await this.model.create(
        [
          {
            code: DEFAULT_STOCK_LOCATION_CODE,
            name: 'Loja',
            isDefault: true,
            isActive: true,
          },
        ],
        { session },
      );
      return created;
    } catch (err) {
      // Corrida entre duas primeiras movimentações: o índice único decide.
      if ((err as { code?: number }).code !== 11000) throw err;
      const raced = await this.findDefault(session);
      if (!raced) throw err;
      return raced;
    }
  }
}
