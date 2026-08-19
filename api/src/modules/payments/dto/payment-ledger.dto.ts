import { ApiProperty } from '@nestjs/swagger';
import { IsMongoId } from 'class-validator';

export class PaymentLedgerQueryDto {
  @ApiProperty({ description: 'Pedido cujo extrato financeiro será lido.' })
  @IsMongoId()
  orderId: string;
}
