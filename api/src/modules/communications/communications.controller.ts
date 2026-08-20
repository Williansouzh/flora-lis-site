import { Body, Controller, Get, Param, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { RequireCapability } from 'src/common/decorators/require-capability.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import { ADMIN_ROLES, type AuthenticatedUser } from 'src/common/roles';
import {
  DeliveryLogQueryDto,
  PublishTemplateDto,
  WebhookLogQueryDto,
} from './dto/communications.dto';
import { DeliveryLogRepository } from './delivery-log.repository';
import { NotificationsRepository } from './notifications.repository';
import { NotificationTemplatesService } from './notification-templates.service';
import { WebhooksRepository } from './webhooks.repository';
import type { NotificationTemplateKey } from './schemas/notification-template.schema';

/** Textos versionados das mensagens ao cliente. */
@ApiTags('communications')
@ApiBearerAuth()
@Roles(...ADMIN_ROLES)
@Controller('notification-templates')
export class NotificationTemplatesController {
  constructor(private readonly templates: NotificationTemplatesService) {}

  @Get()
  @ApiOperation({ summary: 'Versão em uso de cada texto de comunicação.' })
  async list() {
    const notificationTemplates = await this.templates.active();
    return { notificationTemplates };
  }

  @Get(':key/versions')
  @ApiOperation({ summary: 'Histórico de versões de um texto.' })
  async versions(@Param('key') key: NotificationTemplateKey) {
    const notificationTemplateVersions = await this.templates.versions(key);
    return { notificationTemplateVersions };
  }

  @Put(':key')
  @RequireCapability('communications.manage')
  @ApiOperation({
    summary: 'Publica a próxima versão do texto.',
    description:
      'A versão anterior continua legível: as notificações já enviadas ' +
      'apontam para o texto que o cliente de fato recebeu.',
  })
  async publish(
    @Param('key') key: NotificationTemplateKey,
    @Body() dto: PublishTemplateDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const notificationTemplate = await this.templates.publish(
      key,
      dto,
      actor.sub,
    );
    return { notificationTemplate };
  }
}

/** Diagnóstico de entrega: o que saiu, o que falhou e por quê. */
@ApiTags('communications')
@ApiBearerAuth()
@Roles(...ADMIN_ROLES)
@Controller('delivery-log')
export class DeliveryLogController {
  constructor(
    private readonly notifications: NotificationsRepository,
    private readonly webhooks: WebhooksRepository,
    private readonly log: DeliveryLogRepository,
  ) {}

  @Get('notifications')
  @ApiOperation({ summary: 'Mensagens ao cliente e seu estado de entrega.' })
  async listNotifications(@Query() query: DeliveryLogQueryDto) {
    const notifications = await this.notifications.list({
      state: query.state,
      aggregateId: query.orderId,
      limit: query.limit ?? 50,
    });
    return { notifications };
  }

  @Get('notifications/:id/attempts')
  @ApiOperation({ summary: 'Tentativas de entrega de uma mensagem.' })
  async notificationAttempts(@Param('id') id: string) {
    const deliveryAttempts = await this.log.attemptsOf('notification', id);
    return { deliveryAttempts };
  }

  @Get('webhooks')
  @ApiOperation({ summary: 'Entregas de webhook e seu estado.' })
  async listWebhooks(@Query() query: WebhookLogQueryDto) {
    const webhookDeliveries = await this.webhooks.listDeliveries({
      state: query.state,
      eventType: query.eventType,
      limit: query.limit ?? 50,
    });
    return { webhookDeliveries };
  }

  @Get('webhooks/:id/attempts')
  @ApiOperation({ summary: 'Tentativas de uma entrega de webhook.' })
  async webhookAttempts(@Param('id') id: string) {
    const deliveryAttempts = await this.log.attemptsOf('webhook', id);
    return { deliveryAttempts };
  }
}
