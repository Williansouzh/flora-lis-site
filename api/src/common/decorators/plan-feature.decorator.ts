import { SetMetadata } from '@nestjs/common';
import type { PlanLimits } from 'src/modules/tenants/plans';

export type PlanFeature = {
  [K in keyof PlanLimits]: PlanLimits[K] extends boolean ? K : never;
}[keyof PlanLimits];

export const PLAN_FEATURE_KEY = 'planFeature';
export const PlanFeature = (feature: PlanFeature) =>
  SetMetadata(PLAN_FEATURE_KEY, feature);
