import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';
import { FUNNEL_EVENTS, FunnelEvent } from '../schemas/funnel-daily.schema';

export class TrackFunnelDto {
  @ApiProperty({ enum: FUNNEL_EVENTS })
  @IsIn(FUNNEL_EVENTS)
  event: FunnelEvent;
}
