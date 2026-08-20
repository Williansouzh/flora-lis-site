import { Type } from 'class-transformer';
import { IsArray, IsDateString, IsEmail, IsIn, IsInt, IsOptional, IsString, Length, MaxLength, Min, ValidateNested } from 'class-validator';

export class CreateSupplierDto {
  @IsString() @MaxLength(120) name: string;
  @IsOptional() @IsString() tradeName?: string;
  @IsOptional() @IsString() document?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() contactName?: string;
  @IsOptional() @IsString() address?: string;
  @IsOptional() @IsString() paymentTerms?: string;
  @IsOptional() @IsString() notes?: string;
}

export class CreateEntryDto {
  @IsIn(['payable', 'receivable']) direction: string;
  @IsString() description: string;
  @IsOptional() @IsString() counterpartType?: string;
  @IsOptional() @IsString() counterpartId?: string;
  @IsOptional() @IsString() counterpartName?: string;
  @IsOptional() @IsString() categoryId?: string;
  @IsDateString() dueDate: string;
  @IsOptional() @IsDateString() competenceDate?: string;
  @IsInt() @Min(1) amount: number;
  @IsOptional() @IsString() notes?: string;
}

export class SettleEntryDto {
  @IsInt() @Min(1) amount: number;
  @IsDateString() occurredAt: string;
  @IsString() cashAccountId: string;
  @IsString() paymentMethod: string;
  @IsOptional() @IsString() note?: string;
}

export class ReverseSettlementDto {
  @IsOptional() @IsString() reason?: string;
}

export class PurchaseItemDto {
  @IsString() productId: string;
  @IsInt() @Min(1) quantity: number;
  @IsInt() @Min(0) unitCost: number;
  @IsOptional() @IsDateString() expiresAt?: string;
}
export class PurchaseInstallmentDto {
  @IsDateString() dueDate: string;
  @IsInt() @Min(1) amount: number;
}
export class CreatePurchaseDto {
  @IsString() supplierId: string;
  @IsArray() @ValidateNested({ each: true }) @Type(() => PurchaseItemDto) items: PurchaseItemDto[];
  @IsOptional() @IsInt() @Min(0) freightAmount?: number;
  @IsOptional() @IsInt() @Min(0) discountAmount?: number;
  @IsOptional() @IsDateString() expectedAt?: string;
  @IsArray() @ValidateNested({ each: true }) @Type(() => PurchaseInstallmentDto)
  paymentPlan: PurchaseInstallmentDto[];
  @IsOptional() @IsString() notes?: string;
}
export class ReceivePurchaseItemDto {
  @IsString() productId: string;
  @IsInt() @Min(1) quantity: number;
  @IsOptional() @IsDateString() expiresAt?: string;
  /** Custo do que chegou, quando divergiu do combinado. */
  @IsOptional() @IsInt() @Min(0) unitCost?: number;
}
export class ReceivePurchaseDto {
  @IsArray() @ValidateNested({ each: true }) @Type(() => ReceivePurchaseItemDto)
  items: ReceivePurchaseItemDto[];
  /**
   * Chave da conferência. Obrigatória: sem ela, um segundo clique em
   * "receber" dá entrada no estoque duas vezes.
   */
  @IsString() @Length(6, 120) idempotencyKey: string;
  @IsOptional() @IsString() notes?: string;
}
