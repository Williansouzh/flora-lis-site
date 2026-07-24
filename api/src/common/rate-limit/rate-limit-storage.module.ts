import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { MongoThrottlerStorage } from './mongo-throttler.storage';
import {
  ThrottleBucket,
  ThrottleBucketSchema,
} from './schemas/throttle-bucket.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: ThrottleBucket.name, schema: ThrottleBucketSchema },
    ]),
  ],
  providers: [MongoThrottlerStorage],
  exports: [MongoThrottlerStorage],
})
export class RateLimitStorageModule {}
