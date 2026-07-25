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
import { Public } from 'src/common/decorators/public.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import { ShowcaseService } from './showcase.service';
import {
  CreateShowcaseItemDto,
  UpdateShowcaseItemDto,
} from './dto/showcase.dto';

@ApiTags('showcase')
@Controller('showcase')
export class ShowcaseController {
  constructor(private readonly service: ShowcaseService) {}

  /** Carrossel público da landing da plataforma. */
  @Get()
  @Public()
  @ApiOperation({ summary: 'Vitrines de exemplo (landing da plataforma).' })
  async findPublic() {
    return { items: await this.service.findPublic() };
  }

  // ——— Superadmin (gestão da plataforma) ———

  @Get('all')
  @Roles('superadmin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Todas as vitrines (superadmin).' })
  async findAll() {
    return { items: await this.service.findAll() };
  }

  @Post()
  @Roles('superadmin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Cria uma vitrine (superadmin).' })
  async create(@Body() dto: CreateShowcaseItemDto) {
    return { item: await this.service.create(dto) };
  }

  @Put(':id')
  @Roles('superadmin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Atualiza uma vitrine (superadmin).' })
  async update(@Param('id') id: string, @Body() dto: UpdateShowcaseItemDto) {
    return { item: await this.service.update(id, dto) };
  }

  @Delete(':id')
  @Roles('superadmin')
  @HttpCode(200)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Remove uma vitrine (superadmin).' })
  async remove(@Param('id') id: string) {
    await this.service.remove(id);
    return { success: true };
  }
}
