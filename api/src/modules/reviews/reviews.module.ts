import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { LoyaltyModule } from '../loyalty/loyalty.module';
import { MailModule } from '../mail/mail.module';
import { OrdersModule } from '../orders/orders.module';
import { SettingsModule } from '../settings/settings.module';
import { TenantsModule } from '../tenants/tenants.module';
import { Review, ReviewSchema } from './schemas/review.schema';
import { ReviewsController } from './reviews.controller';
import { ReviewsService } from './reviews.service';
import { ReviewInviteService } from './review-invite.service';

/**
 * Avaliações de compra verificada. Depende de pedidos (para provar a compra) e
 * de fidelidade (para creditar os pontos na aprovação); nenhum dos dois depende
 * daqui, então não há ciclo.
 */
@Module({
  imports: [
    MongooseModule.forFeature([{ name: Review.name, schema: ReviewSchema }]),
    OrdersModule,
    LoyaltyModule,
    MailModule,
    SettingsModule,
    TenantsModule,
  ],
  controllers: [ReviewsController],
  providers: [ReviewsService, ReviewInviteService],
  exports: [ReviewsService],
})
export class ReviewsModule {}
