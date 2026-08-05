import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Public } from 'src/common/decorators/public.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import { ADMIN_ROLES } from 'src/common/roles';
import { CommercialService } from './commercial.service';
import { FlowerClubService } from './flower-club.service';
import { PlanFeature } from 'src/common/decorators/plan-feature.decorator';
import { CreateProposalDto, CreateSubscriptionPlanDto, SubscribeDto } from './dto/commercial.dto';

@ApiTags('commercial')
@PlanFeature('allowCommercial')
@Controller('commercial')
export class CommercialController {
  constructor(
    private readonly service: CommercialService,
    private readonly club: FlowerClubService,
  ) {}
  @Get('subscription-plans') @Public() publicPlans() { return this.service.publicPlans(); }
  @Post('subscriptions') @Public() subscribe(@Body() dto: SubscribeDto) { return this.service.subscribe(dto); }
  @Get('admin') @ApiBearerAuth() @Roles(...ADMIN_ROLES) all() { return this.service.all(); }
  @Post('admin/plans') @ApiBearerAuth() @Roles(...ADMIN_ROLES) createPlan(@Body() dto: CreateSubscriptionPlanDto) { return this.service.createPlan(dto); }
  @Post('admin/proposals') @ApiBearerAuth() @Roles(...ADMIN_ROLES) proposal(@Body() dto: CreateProposalDto) { return this.service.createProposal(dto); }
  @Patch('admin/subscriptions/:id/:status') @ApiBearerAuth() @Roles(...ADMIN_ROLES)
  subscriptionStatus(@Param('id') id: string, @Param('status') status: string) { return this.service.setSubscriptionStatus(id, status); }
  @Patch('admin/proposals/:id/:status') @ApiBearerAuth() @Roles(...ADMIN_ROLES)
  proposalStatus(@Param('id') id: string, @Param('status') status: string) { return this.service.setProposalStatus(id, status); }

  /** MRR, churn e ciclos médios do Clube das Flores. */
  @Get('admin/club-metrics') @ApiBearerAuth() @Roles(...ADMIN_ROLES)
  clubMetrics() { return this.club.metrics(); }
}
