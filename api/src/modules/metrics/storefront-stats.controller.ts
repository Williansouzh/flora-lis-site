import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from 'src/common/decorators/public.decorator';
import { MetricsService } from './metrics.service';

/**
 * Números públicos da vitrine (pedidos entregues, clientes, avaliação).
 *
 * Controller SEPARADO do `MetricsController` de propósito: aquele tem
 * `@Roles(...ADMIN_ROLES)` no nível da classe, e `@Public()` num handler ali
 * dentro desativaria só a autenticação — o RolesGuard continuaria exigindo
 * papel de admin. Deixar rota pública convivendo com guarda de classe é o tipo
 * de arranjo que alguém quebra sem perceber numa refatoração futura.
 *
 * Nada aqui identifica ninguém: são contagens agregadas da própria loja,
 * escopadas no tenant pelo plugin do Mongoose.
 */
@ApiTags('metrics')
@Controller('storefront-stats')
export class StorefrontStatsController {
  constructor(private readonly service: MetricsService) {}

  @Get()
  @Public()
  @ApiOperation({ summary: 'Números públicos da loja para a vitrine.' })
  async stats() {
    return this.service.storefrontStats();
  }
}
