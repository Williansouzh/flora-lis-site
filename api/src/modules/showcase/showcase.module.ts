import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  ShowcaseItem,
  ShowcaseItemSchema,
} from './schemas/showcase-item.schema';
import { ShowcaseController } from './showcase.controller';
import { ShowcaseService } from './showcase.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: ShowcaseItem.name, schema: ShowcaseItemSchema },
    ]),
  ],
  controllers: [ShowcaseController],
  providers: [ShowcaseService],
})
export class ShowcaseModule {}
