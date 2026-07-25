import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from 'src/common/decorators/public.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import { ADMIN_ROLES } from 'src/common/roles';
import { currentTenant } from 'src/common/tenant-context';
import { AiCopyService } from '../tenants/ai-copy.service';
import { CampaignsService } from './campaigns.service';
import { CreateCampaignDto } from './dto/create-campaign.dto';
import { GenerateCampaignCopyDto } from './dto/generate-copy.dto';
import { UpdateCampaignDto } from './dto/update-campaign.dto';

@ApiTags('campaigns')
@Controller('campaigns')
export class CampaignsController {
  constructor(
    private readonly service: CampaignsService,
    private readonly ai: AiCopyService,
  ) {}

  /** Campanha que veste a vitrine agora (com produtos) — usada pela home. */
  @Get('active')
  @Public()
  @ApiOperation({ summary: 'Campanha ativa da loja (ou vazio).' })
  async active() {
    return (await this.service.getActive()) ?? { campaign: null, products: [] };
  }

  /** Landing pública de uma campanha ativa por slug. */
  @Get('slug/:slug')
  @Public()
  @ApiOperation({ summary: 'Campanha pública por slug (só se ativa).' })
  async bySlug(@Param('slug') slug: string) {
    return this.service.getPublicBySlug(slug);
  }

  // ——— Admin ———

  /** Gera textos da campanha por IA a partir do nome/tema. */
  @Post('copy')
  @Roles(...ADMIN_ROLES)
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Gera hero/faixa/coleção da campanha por IA.' })
  async generateCopy(@Body() dto: GenerateCampaignCopyDto) {
    return this.ai.generateCampaignCopy({
      storeName: currentTenant()?.name ?? 'a loja',
      campaignName: dto.name,
    });
  }

  @Get()
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Lista as campanhas da loja (admin).' })
  async findAll() {
    return { campaigns: await this.service.findAll() };
  }

  @Get(':id')
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Detalhe de uma campanha (admin).' })
  async findOne(@Param('id') id: string) {
    return { campaign: await this.service.findByIdOrFail(id) };
  }

  @Post()
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Cria uma campanha (admin).' })
  async create(@Body() dto: CreateCampaignDto) {
    return { campaign: await this.service.create(dto) };
  }

  @Put(':id')
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Atualiza uma campanha (admin).' })
  async update(@Param('id') id: string, @Body() dto: UpdateCampaignDto) {
    return { campaign: await this.service.update(id, dto) };
  }

  @Delete(':id')
  @Roles(...ADMIN_ROLES)
  @HttpCode(200)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Remove uma campanha (admin).' })
  async remove(@Param('id') id: string) {
    await this.service.remove(id);
    return { success: true };
  }
}
