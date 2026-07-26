import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

/** Teto defensivo por reserva — uma imagem normalizada nunca chega perto disto. */
const MAX_RESERVE_BYTES = 64 * 1024 * 1024;

export class ReserveStorageDto {
  @ApiProperty({ description: 'Bytes a reservar (tamanho do arquivo).' })
  @IsInt()
  @Min(1)
  @Max(MAX_RESERVE_BYTES)
  bytes: number;

  @ApiPropertyOptional({
    description:
      'Uso real medido pelo BFF, enviado apenas quando a reserva anterior ' +
      'respondeu "needs-init" (semeia o contador uma única vez).',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  seedUsedBytes?: number;
}

export class ReleaseStorageDto {
  @ApiProperty({ description: 'Bytes a devolver ao contador (rollback).' })
  @IsInt()
  @Min(1)
  @Max(MAX_RESERVE_BYTES)
  bytes: number;
}
