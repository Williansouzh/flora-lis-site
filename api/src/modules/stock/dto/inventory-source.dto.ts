import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';
import { INVENTORY_SOURCES } from '../../settings/schemas/settings.schema';

export class SwitchInventorySourceDto {
  @ApiProperty({
    enum: INVENTORY_SOURCES,
    description:
      '`product` é o legado; `balance` põe a projeção e as reservas no comando.',
  })
  @IsIn(INVENTORY_SOURCES as unknown as string[])
  source: (typeof INVENTORY_SOURCES)[number];
}
