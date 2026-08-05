import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuditModule } from '../audit/audit.module';
import { MailModule } from '../mail/mail.module';
import { SettingsModule } from '../settings/settings.module';
import { TenantsModule } from '../tenants/tenants.module';
import { LoyaltyController } from './loyalty.controller';
import { LoyaltyAccountsService } from './loyalty-accounts.service';
import { LoyaltyExpiryService } from './loyalty-expiry.service';
import { LoyaltyLedgerService } from './loyalty-ledger.service';
import { LoyaltyProgramService } from './loyalty-program.service';
import { LoyaltyService } from './loyalty.service';
import {
  LoyaltyAccount,
  LoyaltyAccountSchema,
} from './schemas/loyalty-account.schema';
import {
  LoyaltyEntry,
  LoyaltyEntrySchema,
} from './schemas/loyalty-entry.schema';
import {
  LoyaltyProgram,
  LoyaltyProgramSchema,
} from './schemas/loyalty-program.schema';

/**
 * Programa de fidelidade: pontos, cashback, níveis e o razão que sustenta os
 * dois. Não conhece pedidos nem avaliações — quem integra é o módulo do outro
 * lado, para que a dependência aponte sempre para cá.
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: LoyaltyProgram.name, schema: LoyaltyProgramSchema },
      { name: LoyaltyAccount.name, schema: LoyaltyAccountSchema },
      { name: LoyaltyEntry.name, schema: LoyaltyEntrySchema },
    ]),
    AuditModule,
    MailModule,
    SettingsModule,
    TenantsModule,
  ],
  controllers: [LoyaltyController],
  providers: [
    LoyaltyProgramService,
    LoyaltyAccountsService,
    LoyaltyLedgerService,
    LoyaltyService,
    LoyaltyExpiryService,
  ],
  exports: [
    LoyaltyProgramService,
    LoyaltyAccountsService,
    LoyaltyLedgerService,
    LoyaltyService,
  ],
})
export class LoyaltyModule {}
