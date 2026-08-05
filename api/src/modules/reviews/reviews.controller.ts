import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Types } from 'mongoose';
import { Public } from 'src/common/decorators/public.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import { ADMIN_ROLES } from 'src/common/roles';
import { PaginationQueryDto } from 'src/common/dto/pagination-query.dto';
import { OrdersRepository } from '../orders/orders.repository';
import { ReviewsService } from './reviews.service';
import { CreateReviewDto, ReplyReviewDto } from './dto/create-review.dto';
import {
  REVIEW_OCCASION_LABELS,
  REVIEW_OCCASIONS,
  type ReviewOccasion,
} from './schemas/review.schema';

@ApiTags('reviews')
@Controller('reviews')
export class ReviewsController {
  constructor(
    private readonly service: ReviewsService,
    private readonly orders: OrdersRepository,
  ) {}

  /**
   * Envia uma avaliação de compra verificada (público, rate-limited). A prova
   * de compra é `orderId` + `accessToken`; fica pendente de aprovação.
   */
  @Post()
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(201)
  @ApiOperation({ summary: 'Envia avaliação de produto comprado (público).' })
  async create(@Body() dto: CreateReviewDto) {
    const review = await this.service.create(dto);
    return { review };
  }

  /**
   * Dados da página "avaliar meu pedido": o que foi comprado, o que já foi
   * avaliado e a lista de ocasiões. Autenticada pelo token do pedido, como o
   * resto do acompanhamento público.
   */
  @Get('order/:orderId')
  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: 'Itens avaliáveis de um pedido (público, por token).' })
  async orderForReview(
    @Param('orderId') orderId: string,
    @Query('token') token: string,
  ) {
    if (!Types.ObjectId.isValid(orderId)) {
      throw new NotFoundException('Pedido não encontrado.');
    }
    const order = await this.orders.findById(orderId);
    if (!order || !token || order.accessToken !== token) {
      throw new ForbiddenException('Pedido não encontrado ou link inválido.');
    }
    const reviewed = await this.service.reviewedProductsForOrder(orderId);
    return {
      orderId,
      customerName: order.customerName,
      deliverable: order.status === 'entregue',
      items: order.items.map((item) => ({
        productId: item.productId,
        name: item.name,
        variantLabel: item.variantLabel,
        reviewed: reviewed.includes(item.productId),
      })),
      occasions: REVIEW_OCCASIONS.map((occasion) => ({
        value: occasion,
        label: REVIEW_OCCASION_LABELS[occasion],
      })),
    };
  }

  /** Lista avaliações aprovadas de um produto (público). */
  @Get('product/:productId')
  @Public()
  @ApiOperation({ summary: 'Avaliações aprovadas de um produto.' })
  async findByProduct(
    @Param('productId') productId: string,
    @Query() query: PaginationQueryDto,
    @Query('occasion') occasion?: string,
  ) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const filter = REVIEW_OCCASIONS.includes(occasion as ReviewOccasion)
      ? (occasion as ReviewOccasion)
      : undefined;
    const [{ items, total }, stats, facets] = await Promise.all([
      this.service.findByProduct(productId, page, limit, filter),
      this.service.getProductStats(productId),
      this.service.occasionFacets(productId),
    ]);
    return {
      reviews: items,
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
      occasionFacets: facets,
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

  /** Aprova uma avaliação e credita os pontos ao cliente (admin). */
  @Patch(':id/approve')
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Aprova avaliação e credita pontos (admin).' })
  async approve(@Param('id') id: string) {
    const review = await this.service.approve(id);
    return { review };
  }

  /** Responde publicamente a uma avaliação (admin). */
  @Patch(':id/reply')
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Responde uma avaliação (admin).' })
  async reply(@Param('id') id: string, @Body() dto: ReplyReviewDto) {
    return { review: await this.service.reply(id, dto.reply) };
  }

  /** Fixa/desafixa a avaliação no topo do produto (admin). */
  @Patch(':id/pin')
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Fixa ou desafixa uma avaliação (admin).' })
  async pin(@Param('id') id: string, @Body('pinned') pinned: boolean) {
    return { review: await this.service.setPinned(id, pinned !== false) };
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
