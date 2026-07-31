import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from 'src/common/decorators/public.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import { ADMIN_ROLES } from 'src/common/roles';
import { PaginationQueryDto } from 'src/common/dto/pagination-query.dto';
import { ReviewsService } from './reviews.service';
import { CreateReviewDto } from './dto/create-review.dto';

@ApiTags('reviews')
@Controller('reviews')
export class ReviewsController {
  constructor(private readonly service: ReviewsService) {}

  /** Envia uma avaliação (público, rate-limited). Fica pendente de aprovação. */
  @Post()
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(201)
  @ApiOperation({ summary: 'Envia avaliação de produto (público).' })
  async create(@Body() dto: CreateReviewDto) {
    const review = await this.service.create(dto);
    return { review };
  }

  /** Lista avaliações aprovadas de um produto (público). */
  @Get('product/:productId')
  @Public()
  @ApiOperation({ summary: 'Avaliações aprovadas de um produto.' })
  async findByProduct(
    @Param('productId') productId: string,
    @Query() query: PaginationQueryDto,
  ) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const [{ items, total }, stats] = await Promise.all([
      this.service.findByProduct(productId, page, limit),
      this.service.getProductStats(productId),
    ]);
    return {
      reviews: items,
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
      ...stats,
    };
  }

  /** Estatísticas de avaliação de um produto (público). */
  @Get('product/:productId/stats')
  @Public()
  @ApiOperation({ summary: 'Média e contagem de avaliações de um produto.' })
  async getStats(@Param('productId') productId: string) {
    return this.service.getProductStats(productId);
  }

  /** Melhor avaliação aprovada da loja (seção de depoimento da home). */
  @Get('featured')
  @Public()
  @ApiOperation({ summary: 'Avaliação em destaque da loja (home).' })
  async featured() {
    return { review: await this.service.featured() };
  }

  /** Lista avaliações pendentes (admin). */
  @Get('pending')
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Avaliações pendentes de aprovação (admin).' })
  async findPending(@Query() query: PaginationQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const result = await this.service.findAllPending(page, limit);
    return {
      reviews: result.items,
      total: result.total,
      page,
      limit,
      pages: Math.ceil(result.total / limit),
    };
  }

  /** Lista avaliações aprovadas (admin — para gestão). */
  @Get('approved')
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Avaliações aprovadas (admin).' })
  async findApproved(@Query() query: PaginationQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const result = await this.service.findAllApproved(page, limit);
    return {
      reviews: result.items,
      total: result.total,
      page,
      limit,
      pages: Math.ceil(result.total / limit),
    };
  }

  /** Aprova uma avaliação (admin). */
  @Patch(':id/approve')
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Aprova avaliação (admin).' })
  async approve(@Param('id') id: string) {
    const review = await this.service.approve(id);
    return { review };
  }

  /** Rejeita/exclui uma avaliação (admin). */
  @Delete(':id')
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @HttpCode(204)
  @ApiOperation({ summary: 'Rejeita/remove avaliação (admin).' })
  async reject(@Param('id') id: string) {
    await this.service.reject(id);
  }
}
