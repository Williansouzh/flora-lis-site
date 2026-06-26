import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  PickupPoint,
  PickupPointSchema,
} from './schemas/pickup-point.schema';
import { PickupPointsController } from './pickup-points.controller';
import { PickupPointsService } from './pickup-points.service';
import { PickupPointsRepository } from './pickup-points.repository';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: PickupPoint.name, schema: PickupPointSchema },
    ]),
  ],
  controllers: [PickupPointsController],
  providers: [PickupPointsService, PickupPointsRepository],
  exports: [PickupPointsService],
})
export class PickupPointsModule {}
