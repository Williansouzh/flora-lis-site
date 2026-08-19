import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { OutboxRepository } from '../outbox/outbox.repository';
import {
  OutboxEvent,
  OutboxEventSchema,
} from '../outbox/schemas/outbox-event.schema';
import { PaymentIntentsRepository } from './payment-intents.repository';
import { PaymentLedgerService } from './payment-ledger.service';
import { PaymentTransactionsRepository } from './payment-transactions.repository';
import { RefundsRepository } from './refunds.repository';
import {
  PaymentIntent,
  PaymentIntentSchema,
} from './schemas/payment-intent.schema';
import {
  PaymentTransaction,
  PaymentTransactionSchema,
} from './schemas/payment-transaction.schema';
import { Refund, RefundSchema } from './schemas/refund.schema';

/**
 * Persistência do ledger financeiro. Fica separada de `PaymentsModule` (que
 * fala com o gateway) para que Orders possa escrever fatos financeiros sem
 * arrastar as dependências de rede — e sem criar ciclo entre os módulos.
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: PaymentIntent.name, schema: PaymentIntentSchema },
      { name: PaymentTransaction.name, schema: PaymentTransactionSchema },
      { name: Refund.name, schema: RefundSchema },
      { name: OutboxEvent.name, schema: OutboxEventSchema },
    ]),
  ],
  providers: [
    PaymentLedgerService,
    PaymentIntentsRepository,
    PaymentTransactionsRepository,
    RefundsRepository,
    OutboxRepository,
  ],
  exports: [PaymentLedgerService],
})
export class PaymentLedgerModule {}
