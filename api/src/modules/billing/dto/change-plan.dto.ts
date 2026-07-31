import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';
import { TENANT_PLANS, type TenantPlan } from '../../tenants/schemas/tenant.schema';

export class ChangePlanDto {
  @ApiProperty({ enum: TENANT_PLANS.filter((plan) => plan !== 'free') })
  @IsIn(TENANT_PLANS.filter((plan) => plan !== 'free'))
  plan: Exclude<TenantPlan, 'free'>;
}
