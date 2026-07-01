import { Module } from '@nestjs/common';
import { PixService } from './pix.service';
import { MercadoPagoService } from './mercadopago.service';

/** PaymentsController (webhook) fica no OrdersModule para evitar dependência circular. */
@Module({
  providers: [PixService, MercadoPagoService],
  exports: [PixService, MercadoPagoService],
})
export class PaymentsModule {}
