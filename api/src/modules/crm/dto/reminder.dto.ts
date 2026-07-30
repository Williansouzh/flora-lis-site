import { IsBoolean, IsDateString, IsEmail, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateReminderDto {
  @IsEmail() customerEmail: string;
  @IsString() @MaxLength(100) customerName: string;
  @IsOptional() @IsString() @MaxLength(30) customerPhone?: string;
  @IsIn(['aniversario', 'casamento', 'namoro', 'maes', 'outra']) occasion: string;
  @IsDateString() nextDate: string;
  @IsOptional() @IsBoolean() yearly?: boolean;
  @IsOptional() @IsString() @MaxLength(500) notes?: string;
}
