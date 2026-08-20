import { Body, Controller, Get, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PlanFeature } from 'src/common/decorators/plan-feature.decorator';
import { RequireCapability } from 'src/common/decorators/require-capability.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import { ADMIN_ROLES } from 'src/common/roles';
import { ConversationsService } from './conversations.service';
import {
  ConversationQueryDto,
  UpdateWhatsappConfigDto,
} from './dto/whatsapp.dto';
import { WhatsappConfigService } from './whatsapp-config.service';

/**
 * Canal WhatsApp da loja. O conteúdo da conversa mora no serviço do canal;
 * aqui a loja configura a credencial e enxerga o estado dos atendimentos.
 */
@ApiTags('whatsapp')
@ApiBearerAuth()
@Roles(...ADMIN_ROLES)
@PlanFeature('allowWhatsapp')
@RequireCapability('channel.manage')
@Controller('whatsapp')
export class WhatsappController {
  constructor(
    private readonly config: WhatsappConfigService,
    private readonly conversations: ConversationsService,
  ) {}

  @Get('config')
  @ApiOperation({ summary: 'Configuração do canal (sem o token).' })
  async get() {
    const whatsappConfig = await this.config.get();
    return { whatsappConfig };
  }

  @Put('config')
  @ApiOperation({
    summary: 'Atualiza a configuração do canal.',
    description:
      'O token é guardado cifrado e nunca devolvido. Ativar exige WABA, ' +
      'número e token.',
  })
  async update(@Body() dto: UpdateWhatsappConfigDto) {
    const whatsappConfig = await this.config.update(dto);
    return { whatsappConfig };
  }

  @Get('conversations')
  @ApiOperation({ summary: 'Conversas do canal e em que mãos elas estão.' })
  async list(@Query() query: ConversationQueryDto) {
    const conversations = await this.conversations.list({
      state: query.state,
      limit: query.limit ?? 50,
    });
    return { conversations };
  }
}
