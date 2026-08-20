import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from 'src/common/decorators/public.decorator';
import { AvailabilityService } from './availability.service';
import { QuoteAvailabilityDto } from './dto/availability.dto';

/**
 * Cotação de disponibilidade material. Pública porque a vitrine precisa dela
 * antes do checkout — e ela não muda nada: nenhum estoque é reservado aqui.
 */
@ApiTags('availability')
@Controller('availability')
export class AvailabilityController {
  constructor(private readonly availability: AvailabilityService) {}

  @Post('quote')
  @Public()
  @HttpCode(200)
  @ApiOperation({
    summary: 'Verifica se a variação pode ser produzida para a data.',
    description:
      'Considera receita publicada, perda esperada, saldo livre e validade ' +
      'dos lotes. É leitura: não reserva estoque.',
  })
  async quote(@Body() dto: QuoteAvailabilityDto) {
    const availabilityQuote = await this.availability.quote(dto);
    return { availabilityQuote };
  }
}
