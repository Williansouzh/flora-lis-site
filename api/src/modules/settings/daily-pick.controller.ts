import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from 'src/common/decorators/public.decorator';
import { DailyPickService } from './daily-pick.service';

/** Arranjo do dia da vitrine (público, escopado no tenant pelo host). */
@ApiTags('settings')
@Controller('daily-pick')
export class DailyPickController {
  constructor(private readonly service: DailyPickService) {}

  @Get()
  @Public()
  @ApiOperation({ summary: 'Arranjo do dia e o prazo real para pedir.' })
  async current() {
    const pick = await this.service.current();
    if (!pick) return { product: null, availableUntil: null };
    return {
      product: pick.product.toJSON(),
      availableUntil: pick.availableUntil,
    };
  }
}
