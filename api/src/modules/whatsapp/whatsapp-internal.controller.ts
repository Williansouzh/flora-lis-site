import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiExcludeController, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ServiceOnly } from 'src/common/decorators/service-only.decorator';
import { ConversationsService } from './conversations.service';
import {
  ConsentDto,
  HandoffDto,
  LinkOrderDto,
  StartConversationDto,
} from './dto/whatsapp.dto';
import { WhatsappConfigService } from './whatsapp-config.service';

/**
 * Contrato máquina-a-máquina do serviço de conversa (D-021).
 *
 * O serviço **não escreve no banco** e não conhece regra de negócio: ele
 * resolve a loja, registra a referência da conversa e usa as rotas públicas
 * que a vitrine já usa (catálogo, disponibilidade, `POST /orders`, status do
 * pedido) para tudo que é venda. Assim não existe catálogo, preço nem pedido
 * paralelo fora do core.
 */
@ApiTags('whatsapp')
@ApiExcludeController()
@ServiceOnly()
@Controller('internal/whatsapp')
export class WhatsappInternalController {
  constructor(
    private readonly config: WhatsappConfigService,
    private readonly conversations: ConversationsService,
  ) {}

  @Get('resolve')
  @ApiOperation({ summary: 'Resolve a loja pelo número da Meta.' })
  resolve(@Query('phoneNumberId') phoneNumberId?: string) {
    if (!phoneNumberId?.trim()) {
      throw new BadRequestException('Informe o phoneNumberId.');
    }
    return this.config.resolve(phoneNumberId.trim());
  }

  @Post('conversations')
  @HttpCode(200)
  @ApiOperation({ summary: 'Registra (ou atualiza) a referência da conversa.' })
  async start(@Body() dto: StartConversationDto) {
    const conversation = await this.conversations.start(dto);
    return { conversation };
  }

  @Post('conversations/:id/handoff')
  @HttpCode(200)
  @ApiOperation({ summary: 'Passa a conversa para um humano ou devolve ao robô.' })
  async handoff(@Param('id') id: string, @Body() dto: HandoffDto) {
    const conversation = await this.conversations.handoff(id, dto);
    return { conversation };
  }

  @Post('conversations/:id/consent')
  @HttpCode(200)
  @ApiOperation({ summary: 'Registra o opt-in do contato.' })
  async consent(@Param('id') id: string, @Body() dto: ConsentDto) {
    const conversation = await this.conversations.consent(id, dto);
    return { conversation };
  }

  @Post('conversations/:id/order')
  @HttpCode(200)
  @ApiOperation({ summary: 'Liga o pedido criado pelo canal à conversa.' })
  async linkOrder(@Param('id') id: string, @Body() dto: LinkOrderDto) {
    const conversation = await this.conversations.linkOrder(id, dto.orderId);
    return { conversation };
  }

  @Get('identities/:externalId')
  @ApiOperation({ summary: 'Cliente já vinculado a um contato do canal.' })
  async identity(@Param('externalId') externalId: string) {
    const channelIdentity = await this.conversations.identity(externalId);
    return { channelIdentity };
  }
}
