import { Module } from '@nestjs/common';
import { PixService } from './pix.service';

/** Geração de cobrança PIX (BR Code). Sem estado — só depende do ConfigService. */
@Module({
  providers: [PixService],
  exports: [PixService],
})
export class PaymentsModule {}
