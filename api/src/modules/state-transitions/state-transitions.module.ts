import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  StateTransition,
  StateTransitionSchema,
} from './schemas/state-transition.schema';
import { StateTransitionsRepository } from './state-transitions.repository';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: StateTransition.name, schema: StateTransitionSchema },
    ]),
  ],
  providers: [StateTransitionsRepository],
  exports: [StateTransitionsRepository],
})
export class StateTransitionsModule {}
