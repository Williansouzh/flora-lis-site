import { Global, Module } from '@nestjs/common';
import { MailService } from './mail.service';
import { MailQueue } from './mail.queue';

@Global()
@Module({
  providers: [MailQueue, MailService],
  exports: [MailService],
})
export class MailModule {}
