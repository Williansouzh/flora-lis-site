import { IsArray, IsBoolean, IsIn, IsOptional, IsString, IsUrl } from 'class-validator';
import { INTEGRATION_EVENT_TYPES } from '../integration-events';

export class UpdateIntegrationDto {
  @IsOptional() @IsString() @IsUrl({ require_protocol: true }) webhookUrl?: string;
  @IsOptional() @IsBoolean() webhookActive?: boolean;
  @IsOptional() @IsArray() @IsIn(INTEGRATION_EVENT_TYPES, { each: true })
  webhookEvents?: string[];
  @IsOptional() @IsBoolean() rotateSecret?: boolean;
}
