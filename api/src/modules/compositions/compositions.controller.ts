import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from 'src/common/decorators/roles.decorator';
import { ADMIN_ROLES } from 'src/common/roles';
import { CompositionsService } from './compositions.service';
import {
  CreateCompositionDto,
  PublishCompositionDto,
  QueryCompositionDto,
  UpdateCompositionDto,
} from './dto/composition.dto';

@ApiTags('compositions')
@ApiBearerAuth()
@Roles(...ADMIN_ROLES)
@Controller('compositions')
export class CompositionsController {
  constructor(private readonly service: CompositionsService) {}

  @Get()
  @ApiOperation({ summary: 'Lista templates de composição da loja.' })
  findAll(@Query() query: QueryCompositionDto) {
    return this.service.findAll(query);
  }

  @Post()
  @ApiOperation({ summary: 'Cria uma composição com a primeira versão draft.' })
  create(@Body() dto: CreateCompositionDto) {
    return this.service.create(dto);
  }

  @Get('variants/:variantId/published')
  @ApiOperation({ summary: 'Obtém a versão publicada de uma variant.' })
  findPublishedByVariant(@Param('variantId') variantId: string) {
    return this.service.findPublishedByVariant(variantId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtém template, draft e versão publicada.' })
  findById(@Param('id') id: string) {
    return this.service.findById(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Edita o draft ou arquiva uma composição.' })
  update(@Param('id') id: string, @Body() dto: UpdateCompositionDto) {
    return this.service.update(id, dto);
  }

  @Post(':id/publish')
  @ApiOperation({ summary: 'Publica o draft e abre a próxima versão.' })
  publish(@Param('id') id: string, @Body() dto: PublishCompositionDto) {
    return this.service.publish(id, dto.expectedRevision);
  }
}

