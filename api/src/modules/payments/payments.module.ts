import { Module } from '@nestjs/common';
import { PixService } from './pix.service';
import { MercadoPagoService } from './mercadopago.service';
import { PaymentLedgerController } from './payment-ledger.controller';
import { PaymentLedgerModule } from './payment-ledger.module';

/** PaymentsController (webhook) fica no OrdersModule para evitar dependência circular. */
@Module({
  imports: [PaymentLedgerModule],
  controllers: [PaymentLedgerController],
  providers: [PixService, MercadoPagoService],
  exports: [PixService, MercadoPagoService],
})
export class PaymentsModule {}
