import { Body, Controller, Get, Param, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Roles } from 'src/common/decorators/roles.decorator';
import { ADMIN_ROLES } from 'src/common/roles';
import { UpdateFiscalProfileDto } from './dto/update-fiscal-profile.dto';
import { FiscalProfileService } from './fiscal-profile.service';
import { FiscalService } from './fiscal.service';
import { PlanFeature } from 'src/common/decorators/plan-feature.decorator';

@ApiTags('fiscal')
@ApiBearerAuth()
@Roles(...ADMIN_ROLES)
@PlanFeature('allowFiscal')
@Controller('fiscal')
export class FiscalController {
  constructor(private readonly profiles: FiscalProfileService, private readonly fiscal: FiscalService) {}
  @Get('profile') getProfile() { return this.profiles.get(); }
  @Put('profile') updateProfile(@Body() dto: UpdateFiscalProfileDto) { return this.profiles.save(dto); }
  @Post('orders/:id/retry') async retry(@Param('id') id: string) {
    return { queued: await this.fiscal.retry(id) };
  }
  @Post('orders/:id/cancel') async cancel(
    @Param('id') id: string,
    @Body() body: { reason?: string },
  ) {
    return { cancelled: await this.fiscal.cancel(id, body.reason ?? '') };
  }
}
