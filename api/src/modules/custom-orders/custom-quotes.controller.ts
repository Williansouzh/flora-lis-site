import { Body, Controller, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from 'src/common/decorators/public.decorator';
import { RequireCapability } from 'src/common/decorators/require-capability.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import { ADMIN_ROLES } from 'src/common/roles';
import { CustomQuotesService } from './custom-quotes.service';
import {
  ConvertQuoteDto,
  DraftQuoteDto,
  PublishQuoteDto,
  QuoteDecisionDto,
} from './dto/custom-quote.dto';

/** Orçamentos versionados de um pedido personalizado (D-018). */
@ApiTags('custom-orders')
@ApiBearerAuth()
@Roles(...ADMIN_ROLES)
@Controller('custom-orders/:requestId/quotes')
export class CustomQuotesController {
  constructor(private readonly quotes: CustomQuotesService) {}

  @Get()
  @ApiOperation({ summary: 'Versões de orçamento da solicitação.' })
  async findAll(@Param('requestId') requestId: string) {
    const customQuotes = await this.quotes.list(requestId);
    return { customQuotes };
  }

  @Post()
  @ApiOperation({
    summary: 'Cria uma nova versão de orçamento (rascunho).',
    description:
      'Cada revisão é uma versão nova: a proposta que o cliente já viu ' +
      'continua legível.',
  })
  async draft(
    @Param('requestId') requestId: string,
    @Body() dto: DraftQuoteDto,
  ) {
    const customQuote = await this.quotes.draft(requestId, dto);
    return { customQuote };
  }
}

/** Comandos sobre uma versão específica. */
@ApiTags('custom-orders')
@ApiBearerAuth()
@Roles(...ADMIN_ROLES)
@Controller('custom-quotes')
export class CustomQuoteCommandsController {
  constructor(private readonly quotes: CustomQuotesService) {}

  @Patch(':id')
  @ApiOperation({ summary: 'Corrige um rascunho ainda não enviado.' })
  async update(@Param('id') id: string, @Body() dto: DraftQuoteDto) {
    const customQuote = await this.quotes.updateDraft(id, dto);
    return { customQuote };
  }

  @Post(':id/publish')
  @RequireCapability('quotes.manage')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Envia o orçamento ao cliente.',
    description:
      'O token de resposta volta uma única vez aqui; o banco guarda só o hash.',
  })
  async publish(@Param('id') id: string, @Body() dto: PublishQuoteDto) {
    const { quote, responseToken } = await this.quotes.publish(
      id,
      dto.validityDays,
    );
    return { customQuote: quote, responseToken };
  }

  @Post(':id/convert')
  @RequireCapability('quotes.manage')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Marca o orçamento aceito como convertido no pedido informado.',
    description:
      'Converte uma única vez: dois cliques não viram duas vendas.',
  })
  async convert(@Param('id') id: string, @Body() dto: ConvertQuoteDto) {
    const customQuote = await this.quotes.convert(id, dto.orderId);
    return { customQuote };
  }
}

/** Resposta do cliente pelo link recebido. */
@ApiTags('custom-orders')
@Controller('custom-quotes')
export class CustomQuoteResponseController {
  constructor(private readonly quotes: CustomQuotesService) {}

  @Post(':id/decision')
  @Public()
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Cliente aceita ou recusa o orçamento recebido.' })
  async decide(@Param('id') id: string, @Body() dto: QuoteDecisionDto) {
    const customQuote = await this.quotes.decideByToken(
      id,
      dto.token,
      dto.accept,
      dto.reason ?? '',
    );
    return { customQuote };
  }
}
