import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Roles } from 'src/common/decorators/roles.decorator';
import { ADMIN_ROLES } from 'src/common/roles';
import { CrmService } from './crm.service';
import { CreateReminderDto } from './dto/reminder.dto';
import { PlanFeature } from 'src/common/decorators/plan-feature.decorator';

@ApiTags('crm')
@ApiBearerAuth()
@Roles(...ADMIN_ROLES)
@PlanFeature('allowCrm')
@Controller('crm')
export class CrmController {
  constructor(private readonly service: CrmService) {}
  @Get() dashboard() { return this.service.dashboard(); }
  @Post('reminders') create(@Body() dto: CreateReminderDto) { return this.service.create(dto); }
  @Post('reminders/:id/complete') complete(@Param('id') id: string) { return this.service.complete(id); }
}
