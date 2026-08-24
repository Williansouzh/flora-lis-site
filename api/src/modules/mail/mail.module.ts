import { Global, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Customer, CustomerSchema } from '../customers/schemas/customer.schema';
import { AdminUser, AdminUserSchema } from '../users/schemas/admin-user.schema';
import { MailService } from './mail.service';
import { MailQueue } from './mail.queue';
import { MailTransport } from './mail.transport';
import { RecipientLocaleService } from './recipient-locale.service';

@Global()
@Module({
  /*
   * Os dois schemas entram aqui só para o `RecipientLocaleService` ler UM
   * campo. É menos acoplamento do que a alternativa: sem isso, cada cron que
   * envia e-mail teria que carregar o cliente por conta própria — seis
   * consultas espalhadas em vez de uma, e seis lugares para esquecer.
   */
  imports: [
    MongooseModule.forFeature([
      { name: Customer.name, schema: CustomerSchema },
      { name: AdminUser.name, schema: AdminUserSchema },
    ]),
  ],
  providers: [MailQueue, MailTransport, MailService, RecipientLocaleService],
  exports: [MailService, RecipientLocaleService],
})
export class MailModule {}
