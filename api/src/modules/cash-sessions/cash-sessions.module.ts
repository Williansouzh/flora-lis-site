import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Order, OrderSchema } from '../orders/schemas/order.schema';
import {
  CashSession,
  CashSessionSchema,
} from './schemas/cash-session.schema';
import { CashSessionsController } from './cash-sessions.controller';
import { CashSessionsService } from './cash-sessions.service';

/**
 * Controle de caixa do PDV. Registra o model de Order (só leitura, para somar
 * as vendas em dinheiro da sessão) em vez de importar OrdersModule — evita ciclo
 * com o PDV, que consome ESTE serviço para carimbar a venda.
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: CashSession.name, schema: CashSessionSchema },
      { name: Order.name, schema: OrderSchema },
    ]),
  ],
  controllers: [CashSessionsController],
  providers: [CashSessionsService],
  exports: [CashSessionsService],
})
export class CashSessionsModule {}
