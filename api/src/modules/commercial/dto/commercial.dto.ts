import { Type } from 'class-transformer';
import { IsArray, IsBoolean, IsDateString, IsEmail, IsIn, IsInt, IsOptional, IsString, Min, ValidateNested } from 'class-validator';

export class CreateSubscriptionPlanDto {
  @IsString() name: string;
  @IsOptional() @IsString() description?: string;
  @IsInt() @Min(1) price: number;
  @IsIn(['weekly', 'biweekly', 'monthly']) frequency: string;
  @IsOptional() @IsArray() @IsString({ each: true }) productIds?: string[];
  @IsOptional() @IsBoolean() active?: boolean;
}
export class SubscribeDto {
  @IsString() planId: string;
  @IsString() customerName: string;
  @IsEmail() customerEmail: string;
  @IsString() customerPhone: string;
  @IsOptional() @IsString() deliveryAddress?: string;
}
export class ProposalItemDto {
  @IsString() description: string;
  @IsInt() @Min(1) quantity: number;
  @IsInt() @Min(0) unitPrice: number;
  @IsInt() @Min(0) frozenUnitCost: number;
}
export class CreateProposalDto {
  @IsString() title: string;
  @IsString() customerName: string;
  @IsEmail() customerEmail: string;
  @IsOptional() @IsString() customerPhone?: string;
  @IsDateString() eventDate: string;
  @IsOptional() @IsString() venue?: string;
  @IsArray() @ValidateNested({ each: true }) @Type(() => ProposalItemDto) items: ProposalItemDto[];
  @IsOptional() @IsInt() @Min(0) discount?: number;
  @IsOptional() @IsString() notes?: string;
}
