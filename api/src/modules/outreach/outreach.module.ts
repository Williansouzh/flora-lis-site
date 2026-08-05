import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CouponsModule } from '../coupons/coupons.module';
import {
  CustomerReminder,
  CustomerReminderSchema,
} from '../crm/schemas/customer-reminder.schema';
import { LoyaltyModule } from '../loyalty/loyalty.module';
import {
  LoyaltyAccount,
  LoyaltyAccountSchema,
} from '../loyalty/schemas/loyalty-account.schema';
import { MailModule } from '../mail/mail.module';
import { SettingsModule } from '../settings/settings.module';
import { TenantsModule } from '../tenants/tenants.module';
import { OutreachService } from './outreach.service';

/**
 * Régua de relacionamento com o comprador (lembrete de data, reativação).
 *
 * Módulo próprio porque cruza CRM, fidelidade e cupons. Ficasse dentro de
 * qualquer um dos três, criaria o ciclo que hoje não existe — aqui a seta
 * aponta só para dentro.
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: CustomerReminder.name, schema: CustomerReminderSchema },
      { name: LoyaltyAccount.name, schema: LoyaltyAccountSchema },
    ]),
    CouponsModule,
    LoyaltyModule,
    MailModule,
    SettingsModule,
    TenantsModule,
  ],
  providers: [OutreachService],
})
export class OutreachModule {}
