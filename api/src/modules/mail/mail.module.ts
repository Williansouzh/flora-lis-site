import { Global, Module } from '@nestjs/common';
import { MailService } from './mail.service';
import { MailQueue } from './mail.queue';
import { MailTransport } from './mail.transport';

@Global()
@Module({
  providers: [MailQueue, MailTransport, MailService],
  exports: [MailService],
})
export class MailModule {}
