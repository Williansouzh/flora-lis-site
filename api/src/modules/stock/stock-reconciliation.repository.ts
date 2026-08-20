import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  StockDiscrepancy,
  StockDiscrepancyDocument,
  type StockDiscrepancyKind,
} from './schemas/stock-discrepancy.schema';
import {
  ReconciliationTrigger,
  StockReconciliationRun,
  StockReconciliationRunDocument,
} from './schemas/stock-reconciliation-run.schema';

export interface DiscrepancyInput {
  runId: Types.ObjectId;
  inventoryItemId: Types.ObjectId;
  locationId: Types.ObjectId;
  productId: Types.ObjectId | null;
  kind: StockDiscrepancy['kind'];
  expected: number;
  actual: number;
  delta: number;
}

@Injectable()
export class StockReconciliationRepository {
  constructor(
    @InjectModel(StockReconciliationRun.name)
    private readonly runs: Model<StockReconciliationRunDocument>,
    @InjectModel(StockDiscrepancy.name)
    private readonly discrepancies: Model<StockDiscrepancyDocument>,
  ) {}

  async createRun(
    trigger: ReconciliationTrigger,
    requestedBy: string,
  ): Promise<StockReconciliationRunDocument> {
    const [run] = await this.runs.create([
      { trigger, requestedBy, state: 'pending' },
    ]);
    return run;
  }

  findRun(id: string): Promise<StockReconciliationRunDocument | null> {
    if (!Types.ObjectId.isValid(id)) return Promise.resolve(null);
    return this.runs.findById(id).exec();
  }

  /** Runs mais recentes da loja, para a tela de conferência. */
  listRuns(limit = 20): Promise<StockReconciliationRunDocument[]> {
    return this.runs.find().sort({ createdAt: -1 }).limit(limit).exec();
  }

  /** Última conferência concluída — a medição que autoriza (ou não) o cutover. */
  findLastCompletedRun(): Promise<StockReconciliationRunDocument | null> {
    return this.runs
      .findOne({ state: 'completed' })
      .sort({ finishedAt: -1 })
      .exec();
  }

  /** Quantas diferenças de um tipo a conferência encontrou. */
  countDiscrepancies(runId: string, kind: StockDiscrepancyKind): Promise<number> {
    if (!Types.ObjectId.isValid(runId)) return Promise.resolve(0);
    return this.discrepancies
      .countDocuments({ runId: new Types.ObjectId(runId), kind })
      .exec();
  }

  /** Já existe conferência em aberto? Evita fila de runs idênticas. */
  findOpenRun(): Promise<StockReconciliationRunDocument | null> {
    return this.runs
      .findOne({ state: { $in: ['pending', 'running'] } })
      .sort({ createdAt: 1 })
      .exec();
  }

  /**
   * Toma a próxima run devida com lease. `running` com lease vencido volta
   * para a fila: worker que morreu no meio não trava a conferência.
   */
  claimRun(
    leaseUntil: Date,
  ): Promise<StockReconciliationRunDocument | null> {
    const now = new Date();
    return this.runs
      .findOneAndUpdate(
        {
          $or: [
            { state: 'pending' },
            { state: 'running', leaseUntil: { $lte: now } },
          ],
        },
        {
          $set: { state: 'running', leaseUntil, startedAt: now },
          $inc: { attempts: 1 },
        },
        { new: true, sort: { createdAt: 1 } },
      )
      .exec();
  }

  /** Salva o progresso do lote e devolve o lease para o próximo tick. */
  saveProgress(
    id: string,
    cursor: string | null,
    itemsChecked: number,
    discrepanciesFound: number,
  ): Promise<StockReconciliationRunDocument | null> {
    return this.runs
      .findOneAndUpdate(
        { _id: id, state: 'running' },
        {
          $set: { cursor, leaseUntil: null },
          $inc: { itemsChecked, discrepanciesFound },
        },
        { new: true },
      )
      .exec();
  }

  finishRun(
    id: string,
    itemsChecked: number,
    discrepanciesFound: number,
  ): Promise<StockReconciliationRunDocument | null> {
    return this.runs
      .findOneAndUpdate(
        { _id: id, state: 'running' },
        {
          $set: {
            state: 'completed',
            finishedAt: new Date(),
            leaseUntil: null,
            lastError: '',
          },
          $inc: { itemsChecked, discrepanciesFound },
        },
        { new: true },
      )
      .exec();
  }

  failRun(
    id: string,
    message: string,
  ): Promise<StockReconciliationRunDocument | null> {
    return this.runs
      .findOneAndUpdate(
        { _id: id, state: 'running' },
        {
          $set: {
            state: 'failed',
            finishedAt: new Date(),
            leaseUntil: null,
            lastError: message,
          },
        },
        { new: true },
      )
      .exec();
  }

  async recordDiscrepancies(inputs: DiscrepancyInput[]): Promise<void> {
    if (inputs.length === 0) return;
    await this.discrepancies.insertMany(inputs);
  }

  listDiscrepancies(
    runId: string,
    limit = 100,
  ): Promise<StockDiscrepancyDocument[]> {
    if (!Types.ObjectId.isValid(runId)) return Promise.resolve([]);
    return this.discrepancies
      .find({ runId: new Types.ObjectId(runId) })
      .sort({ createdAt: 1 })
      .limit(limit)
      .exec();
  }
}
