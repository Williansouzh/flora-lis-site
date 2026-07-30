import { IsBoolean, IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class UpdateFiscalProfileDto {
  @IsBoolean() enabled: boolean;
  @IsBoolean() draftMode: boolean;
  @IsIn(['homologacao', 'producao']) environment: 'homologacao' | 'producao';
  @IsString() @Matches(/^\d{14}$/) cnpj: string;
  @IsString() @MaxLength(160) razaoSocial: string;
  @IsString() @MaxLength(30) inscricaoEstadual: string;
  @IsIn(['simples', 'mei', 'normal']) regime: 'simples' | 'mei' | 'normal';
  @IsOptional() @IsString() certificateA1?: string;
  @IsOptional() @IsString() certificatePassword?: string;
  @IsOptional() @IsString() csc?: string;
  @IsString() cscId: string;
  @IsOptional() @IsString() providerRef?: string;
  @IsIn(['nfce', 'nfe']) docTypeDefault: 'nfce' | 'nfe';
  @IsBoolean() pdvFiscalDefault: boolean;
  @IsString() street: string;
  @IsString() number: string;
  @IsOptional() @IsString() complement?: string;
  @IsString() neighborhood: string;
  @IsString() city: string;
  @IsString() @Matches(/^[A-Z]{2}$/) state: string;
  @IsString() @Matches(/^\d{8}$/) zipCode: string;
}
