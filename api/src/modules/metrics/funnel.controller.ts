import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from 'src/common/decorators/public.decorator';
import { FunnelService } from './funnel.service';
import { TrackFunnelDto } from './dto/track-funnel.dto';

/**
 * Sink PÚBLICO dos eventos de funil da vitrine. Controller separado do
 * `MetricsController` (que é `@Roles(...ADMIN_ROLES)` no nível da classe) —
 * mesma razão do `StorefrontStatsController`: `@Public()` sob guarda de classe
 * desligaria só a autenticação, não o RolesGuard.
 *
 * O tenant vem do host (middleware) e o payload é só o nome do evento — sem
 * PII, sem id de sessão. Rate-limit generoso porque um pageview legítimo dispara
 * eventos; o valor é a tendência agregada, não a contagem exata.
 */
@ApiTags('metrics')
@Controller('metrics/funnel')
export class FunnelController {
  constructor(private readonly funnel: FunnelService) {}

  @Post('track')
  @Public()
  @HttpCode(204)
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @ApiOperation({ summary: 'Registra um evento de funil da vitrine (agregado).' })
  async track(@Body() dto: TrackFunnelDto): Promise<void> {
    await this.funnel.record(dto.event);
  }
}
