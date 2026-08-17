import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model } from 'mongoose';
import {
  StateTransition,
  StateTransitionDocument,
} from './schemas/state-transition.schema';

export interface StateTransitionRecordInput {
  aggregateType: string;
  aggregateId: string;
  fromState: string;
  toState: string;
  expectedState: string | null;
  idempotencyKey: string;
  commandVersion: 'state-transition/v1';
  actorType: StateTransition['actorType'];
  actorId: string;
  actorRole: string;
  reason: string;
  correlationId: string;
}

@Injectable()
export class StateTransitionsRepository {
  constructor(
    @InjectModel(StateTransition.name)
    private readonly model: Model<StateTransitionDocument>,
  ) {}

  findByIdempotencyKey(
    aggregateType: string,
    aggregateId: string,
    idempotencyKey: string,
    session?: ClientSession,
  ): Promise<StateTransitionDocument | null> {
    const query = this.model.findOne({
      aggregateType,
      aggregateId,
      idempotencyKey,
    });
    if (session) query.session(session);
    return query.exec();
  }

  async create(
    input: StateTransitionRecordInput,
    session?: ClientSession,
  ): Promise<StateTransitionDocument> {
    const [record] = await this.model.create([input], { session });
    return record;
  }
}
