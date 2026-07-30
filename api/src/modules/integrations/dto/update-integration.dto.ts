import { IsArray, IsBoolean, IsIn, IsOptional, IsString, IsUrl } from 'class-validator';

export class UpdateIntegrationDto {
  @IsOptional() @IsString() @IsUrl({ require_protocol: true }) webhookUrl?: string;
  @IsOptional() @IsBoolean() webhookActive?: boolean;
  @IsOptional() @IsArray() @IsIn(['order.created', 'order.status_changed'], { each: true })
  webhookEvents?: string[];
  @IsOptional() @IsBoolean() rotateSecret?: boolean;
}
