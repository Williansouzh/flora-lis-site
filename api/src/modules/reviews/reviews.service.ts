import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model, Types } from 'mongoose';
import { ApiEntity, toApiEntity } from 'src/common/schema.helpers';
import { LoyaltyAccountsService } from '../loyalty/loyalty-accounts.service';
import { LoyaltyService } from '../loyalty/loyalty.service';
import { OrdersRepository } from '../orders/orders.repository';
import { Review, ReviewDocument, type ReviewOccasion } from './schemas/review.schema';
import { CreateReviewDto } from './dto/create-review.dto';

function isDuplicateKey(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 11_000
  );
}

@Injectable()
export class ReviewsService {
  private readonly logger = new Logger(ReviewsService.name);

  constructor(
    @InjectModel(Review.name) private readonly model: Model<ReviewDocument>,
    private readonly orders: OrdersRepository,
    private readonly accounts: LoyaltyAccountsService,
    private readonly loyalty: LoyaltyService,
  ) {}

  /**
   * Registra uma avaliação de **compra verificada**.
   *
   * Três checagens, nesta ordem, todas obrigatórias:
   *  1. o pedido existe e o `accessToken` confere (a mesma capability do link
   *     de acompanhamento — funciona para quem comprou sem criar conta);
   *  2. o pedido está `entregue` — avaliar o que ainda não chegou não é
   *     avaliação, é expectativa;
   *  3. o produto avaliado estava naquele pedido.
   *
   * O índice único `(orderId, productId)` fecha a quarta porta: reenviar a
   * mesma avaliação para ganhar pontos de novo.
   */
  async create(dto: CreateReviewDto): Promise<ReviewDocument> {
    if (!Types.ObjectId.isValid(dto.orderId)) {
      throw new NotFoundException('Pedido não encontrado.');
    }
    const order = await this.orders.findById(dto.orderId);
    if (!order || order.accessToken !== dto.accessToken) {
      throw new ForbiddenException('Pedido não encontrado ou link inválido.');
    }
    if (order.status !== 'entregue') {
      throw new BadRequestException(
        'A avaliação fica disponível depois que o pedido é entregue.',
      );
    }
    if (!order.items.some((item) => item.productId === dto.productId)) {
      throw new BadRequestException('Este produto não faz parte do pedido.');
    }

    try {
      return await this.model.create({
        productId: dto.productId,
        orderId: dto.orderId,
        // O nome vem do PEDIDO: campo livre que aparece na vitrine é convite
        // para se passar por outra pessoa.
        customerName: order.customerName,
        customerEmail: order.customerEmail ?? '',
        rating: dto.rating,
        text: dto.text ?? '',
        photoUrl: dto.photoUrl ?? null,
        occasion: dto.occasion ?? '',
        isApproved: false,
      });
    } catch (err) {
      if (isDuplicateKey(err)) {
        throw new ConflictException('Você já avaliou este produto neste pedido.');
      }
      throw err;
    }
  }

  /**
   * Melhor avaliação aprovada da loja para a home: maior nota, com texto, mais
   * recente como desempate. `null` quando ainda não há nenhuma — a seção então
   * cai no depoimento-modelo do template.
   */
  async featured(): Promise<ApiEntity<Review> | null> {
    const doc = await this.model
      .findOne({ isApproved: true, text: { $ne: '' } })
      .sort({ rating: -1, createdAt: -1 })
      .lean()
      .exec();
    return doc ? toApiEntity(doc) : null;
  }

  /**
   * Avaliações de um produto, opcionalmente filtradas por ocasião. As fixadas
   * pela loja vêm primeiro — é a única ordenação que o lojista controla.
   */
  async findByProduct(
    productId: string,
    page = 1,
    limit = 20,
    occasion?: ReviewOccasion,
  ): Promise<{ items: ApiEntity<Review>[]; total: number }> {
    const query: FilterQuery<ReviewDocument> = { productId, isApproved: true };
    if (occasion) query.occasion = occasion;
    const [documents, total] = await Promise.all([
      this.model
        .find(query)
        .sort({ isPinned: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      this.model.countDocuments(query),
    ]);
    return { items: documents.map(toApiEntity), total };
  }

  /** Quantas avaliações aprovadas há por ocasião (alimenta o filtro na vitrine). */
  async occasionFacets(
    productId: string,
  ): Promise<{ occasion: string; count: number }[]> {
    const rows = await this.model.aggregate<{ _id: string; count: number }>([
      { $match: { productId, isApproved: true, occasion: { $ne: '' } } },
      { $group: { _id: '$occasion', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]);
    return rows.map((row) => ({ occasion: row._id, count: row.count }));
  }

  async findAllPending(page = 1, limit = 20): Promise<{ items: ApiEntity<Review>[]; total: number }> {
    const [documents, total] = await Promise.all([
      this.model
        .find({ isApproved: false })
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      this.model.countDocuments({ isApproved: false }),
    ]);
    return { items: documents.map(toApiEntity), total };
  }

  async findAllApproved(page = 1, limit = 20): Promise<{ items: ApiEntity<Review>[]; total: number }> {
    const [documents, total] = await Promise.all([
      this.model
        .find({ isApproved: true })
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      this.model.countDocuments({ isApproved: true }),
    ]);
    return { items: documents.map(toApiEntity), total };
  }

  /**
   * Aprova e credita os pontos.
   *
   * O crédito acontece AQUI, não no envio: pagar por conteúdo antes de olhar
   * abre uma torneira de avaliação lixo, e o valor de uma avaliação para a
   * loja está justamente em ser confiável. A transição `isApproved: false →
   * true` é condicional, então reaprovar não credita de novo (e a `dedupeKey`
   * do razão é a segunda barreira).
   */
  async approve(id: string): Promise<ReviewDocument> {
    const updated = await this.model
      .findOneAndUpdate(
        { _id: id, isApproved: false },
        { $set: { isApproved: true } },
        { new: true },
      )
      .exec();
    if (!updated) {
      const existing = await this.model.findById(id).exec();
      if (!existing) throw new NotFoundException('Avaliação não encontrada.');
      return existing;
    }

    if (updated.customerEmail) {
      try {
        const account = await this.accounts.ensure({
          email: updated.customerEmail,
          name: updated.customerName,
        });
        const points = await this.loyalty.awardReviewPoints({
          accountId: account.id as string,
          reviewId: updated.id as string,
          textLength: updated.text.trim().length,
          hasPhoto: Boolean(updated.photoUrl),
        });
        if (points > 0) {
          updated.pointsAwarded = points;
          await this.model
            .updateOne({ _id: id }, { $set: { pointsAwarded: points } })
            .exec();
        }
      } catch (err) {
        // Fidelidade é benefício, não requisito da moderação: falhar aqui não
        // pode impedir o lojista de publicar a avaliação.
        this.logger.error(
          `Avaliação ${id} aprovada, mas os pontos não foram creditados`,
          err as Error,
        );
      }
    }

    return updated;
  }

  async reject(id: string): Promise<void> {
    const deleted = await this.model.findByIdAndDelete(id);
    if (!deleted) throw new NotFoundException('Avaliação não encontrada.');
  }

  /** Resposta pública da loja. */
  async reply(id: string, text: string): Promise<ReviewDocument> {
    const updated = await this.model
      .findByIdAndUpdate(id, { $set: { adminReply: text } }, { new: true })
      .exec();
    if (!updated) throw new NotFoundException('Avaliação não encontrada.');
    return updated;
  }

  /** Fixa/desafixa no topo da lista do produto. */
  async setPinned(id: string, pinned: boolean): Promise<ReviewDocument> {
    const updated = await this.model
      .findByIdAndUpdate(id, { $set: { isPinned: pinned } }, { new: true })
      .exec();
    if (!updated) throw new NotFoundException('Avaliação não encontrada.');
    return updated;
  }

  async getProductStats(productId: string): Promise<{ average: number; count: number }> {
    const result = await this.model.aggregate<{ average: number; count: number }>([
      { $match: { productId, isApproved: true } },
      { $group: { _id: null, average: { $avg: '$rating' }, count: { $sum: 1 } } },
    ]);
    if (!result.length) return { average: 0, count: 0 };
    return { average: Math.round(result[0].average * 10) / 10, count: result[0].count };
  }

  /** Ids de produto de um pedido que JÁ foram avaliados (tela de avaliação). */
  async reviewedProductsForOrder(orderId: string): Promise<string[]> {
    const done = await this.model
      .find({ orderId })
      .select('productId')
      .lean()
      .exec();
    return done.map((review) => review.productId);
  }
}
