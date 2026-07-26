import { Global, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CronLockService } from './cron-lock.service';
import { CronLock, CronLockSchema } from './schemas/cron-lock.schema';

/**
 * Global: qualquer módulo com cron não-idempotente injeta o `CronLockService`
 * sem precisar reimportar a feature do Mongoose.
 */
@Global()
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: CronLock.name, schema: CronLockSchema },
    ]),
  ],
  providers: [CronLockService],
  exports: [CronLockService],
})
export class CronLockModule {}
