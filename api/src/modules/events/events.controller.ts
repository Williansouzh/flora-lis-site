import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from 'src/common/decorators/public.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import { ADMIN_ROLES } from 'src/common/roles';
import { EventsService } from './events.service';
import { CreateEventDto } from './dto/create-event.dto';
import { UpdateEventDto } from './dto/update-event.dto';
import { RegisterDto } from './dto/register.dto';

@ApiTags('events')
@Controller('events')
export class EventsController {
  constructor(private readonly service: EventsService) {}

  @Get()
  @Public()
  @ApiOperation({
    summary:
      'Lista eventos. ?onlyActive=true só os ativos; ?page=N retorna paginado (admin).',
  })
  async findAll(
    @Query('onlyActive') onlyActive?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    if (page !== undefined) {
      return this.service.findAllPaginated(Number(page) || 1, Number(limit) || 20);
    }
    const events = await this.service.findAll(onlyActive === 'true');
    return { events };
  }

  @Get(':slug')
  @Public()
  @ApiOperation({ summary: 'Busca um evento pelo slug.' })
  async findBySlug(@Param('slug') slug: string) {
    const event = await this.service.findBySlug(slug);
    return { event };
  }

  @Post()
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Cria um evento (admin).' })
  async create(@Body() dto: CreateEventDto) {
    const event = await this.service.create(dto);
    return { event };
  }

  @Put(':id')
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Atualiza um evento (admin).' })
  async update(@Param('id') id: string, @Body() dto: UpdateEventDto) {
    const event = await this.service.update(id, dto);
    return { event };
  }

  @Delete(':id')
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @HttpCode(200)
  @ApiOperation({ summary: 'Remove um evento (admin).' })
  async remove(@Param('id') id: string) {
    await this.service.remove(id);
    return { success: true };
  }

  @Post(':id/registrations')
  @Public()
  @HttpCode(201)
  @ApiOperation({ summary: 'Inscreve um participante no evento (público).' })
  async register(@Param('id') id: string, @Body() dto: RegisterDto) {
    const { event } = await this.service.register(id, dto);
    return { event };
  }

  @Get(':id/registrations')
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Lista inscrições de um evento (admin).' })
  async listRegistrations(@Param('id') id: string) {
    const registrations = await this.service.listRegistrations(id);
    return { registrations };
  }
}
