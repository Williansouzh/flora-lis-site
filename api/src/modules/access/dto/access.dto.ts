import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, Length } from 'class-validator';
import { CAPABILITIES } from 'src/common/access/capabilities';
import { GRANT_EFFECTS } from '../schemas/permission-grant.schema';

export class DecidePermissionDto {
  @ApiProperty({ enum: CAPABILITIES })
  @IsIn(CAPABILITIES as unknown as string[])
  capability: (typeof CAPABILITIES)[number];

  @ApiProperty({
    enum: GRANT_EFFECTS,
    description: 'allow dá o que o papel não dá; deny tira o que ele dá.',
  })
  @IsIn(GRANT_EFFECTS as unknown as string[])
  effect: (typeof GRANT_EFFECTS)[number];

  @ApiPropertyOptional({ description: 'Por que a loja decidiu isso.' })
  @IsOptional()
  @IsString()
  @Length(0, 200)
  reason?: string;
}
