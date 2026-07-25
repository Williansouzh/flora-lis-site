import { PartialType } from '@nestjs/swagger';
import { CreateCampaignDto } from './create-campaign.dto';

/** Atualização parcial de campanha (todos os campos opcionais). */
export class UpdateCampaignDto extends PartialType(CreateCampaignDto) {}
