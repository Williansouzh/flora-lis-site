import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { CONFIGURATION_LIST_LIMIT } from 'src/common/collection-limits';
import {
  SubstitutionPolicy,
  SubstitutionPolicyDocument,
} from './schemas/substitution-policy.schema';
import {
  ProposalState,
  SubstitutionProposal,
  SubstitutionProposalDocument,
} from './schemas/substitution-proposal.schema';

@Injectable()
export class SubstitutionRepository {
  constructor(
    @InjectModel(SubstitutionPolicy.name)
    private readonly policies: Model<SubstitutionPolicyDocument>,
    @InjectModel(SubstitutionProposal.name)
    private readonly proposals: Model<SubstitutionProposalDocument>,
  ) {}

  /** Política vigente da loja; a v1 padrão nasce na primeira consulta. */
  async currentPolicy(): Promise<SubstitutionPolicyDocument> {
    const existing = await this.policies
      .findOne({ isActive: true })
      .sort({ version: -1 })
      .exec();
    if (existing) return existing;

    try {
      const [created] = await this.policies.create([{ version: 1 }]);
      return created;
    } catch (err) {
      if ((err as { code?: number }).code !== 11000) throw err;
      const raced = await this.policies
        .findOne({ isActive: true })
        .sort({ version: -1 })
        .exec();
      if (!raced) throw err;
      return raced;
    }
  }

  /** Nova versão da política; a anterior continua legível para as propostas. */
  async publishPolicy(
    data: Partial<SubstitutionPolicy>,
  ): Promise<SubstitutionPolicyDocument> {
    const current = await this.currentPolicy();
    await this.policies
      .updateOne({ _id: current._id }, { $set: { isActive: false } })
      .exec();
    const [created] = await this.policies.create([
      {
        version: current.version + 1,
        defaultMode: data.defaultMode ?? current.defaultMode,
        preapprovedCostTolerancePercent:
          data.preapprovedCostTolerancePercent ??
          current.preapprovedCostTolerancePercent,
        consentWindowHours:
          data.consentWindowHours ?? current.consentWindowHours,
        isActive: true,
      },
    ]);
    return created;
  }

  async createProposal(
    data: Partial<SubstitutionProposal>,
  ): Promise<{ proposal: SubstitutionProposalDocument; created: boolean }> {
    const key = data.idempotencyKey as string;
    const existing = await this.proposals
      .findOne({ idempotencyKey: key })
      .exec();
    if (existing) return { proposal: existing, created: false };

    try {
      const [proposal] = await this.proposals.create([data]);
      return { proposal, created: true };
    } catch (err) {
      if ((err as { code?: number }).code !== 11000) throw err;
      const raced = await this.proposals
        .findOne({ idempotencyKey: key })
        .exec();
      if (!raced) throw err;
      return { proposal: raced, created: false };
    }
  }

  findProposal(id: string): Promise<SubstitutionProposalDocument | null> {
    if (!Types.ObjectId.isValid(id)) return Promise.resolve(null);
    return this.proposals.findById(id).exec();
  }

  listByOrder(orderId: string): Promise<SubstitutionProposalDocument[]> {
    if (!Types.ObjectId.isValid(orderId)) return Promise.resolve([]);
    return this.proposals
      .find({ orderId: new Types.ObjectId(orderId) })
      .sort({ createdAt: 1 })
      .exec();
  }

  listByState(state: ProposalState): Promise<SubstitutionProposalDocument[]> {
    return this.proposals
      .find({ state })
      .sort({ createdAt: 1 })
      .limit(CONFIGURATION_LIST_LIMIT)
      .exec();
  }

  /**
   * Sai de `proposed` uma única vez. É esta escrita condicional que impede
   * duas respostas (ou uma resposta e uma expiração) valerem ao mesmo tempo.
   */
  decide(
    id: Types.ObjectId,
    state: 'approved' | 'rejected' | 'expired',
    decidedBy: string,
    reason: string,
  ): Promise<SubstitutionProposalDocument | null> {
    return this.proposals
      .findOneAndUpdate(
        { _id: id, state: 'proposed' },
        { $set: { state, decidedBy, reason, decidedAt: new Date() } },
        { new: true },
      )
      .exec();
  }

  /** Aplicar só é possível a partir de `approved`. */
  markApplied(
    id: Types.ObjectId,
  ): Promise<SubstitutionProposalDocument | null> {
    return this.proposals
      .findOneAndUpdate(
        { _id: id, state: 'approved' },
        { $set: { state: 'applied' } },
        { new: true },
      )
      .exec();
  }

  findExpired(now: Date, limit: number): Promise<SubstitutionProposalDocument[]> {
    return this.proposals
      .find({ state: 'proposed', expiresAt: { $lte: now } })
      .limit(limit)
      .exec();
  }
}
