import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ApiEntity, toApiEntity } from 'src/common/schema.helpers';
import { Review, ReviewDocument } from './schemas/review.schema';
import { CreateReviewDto } from './dto/create-review.dto';

@Injectable()
export class ReviewsService {
  constructor(
    @InjectModel(Review.name) private readonly model: Model<ReviewDocument>,
  ) {}

  async create(dto: CreateReviewDto): Promise<ReviewDocument> {
    return this.model.create({
      productId: dto.productId,
      customerName: dto.customerName,
      rating: dto.rating,
      text: dto.text ?? '',
      photoUrl: dto.photoUrl ?? null,
      isApproved: false,
    });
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

  async findByProduct(
    productId: string,
    page = 1,
    limit = 20,
  ): Promise<{ items: ApiEntity<Review>[]; total: number }> {
    const query = { productId, isApproved: true };
    const [documents, total] = await Promise.all([
      this.model
        .find(query)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      this.model.countDocuments(query),
    ]);
    return { items: documents.map(toApiEntity), total };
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

  async approve(id: string): Promise<ReviewDocument> {
    const updated = await this.model.findByIdAndUpdate(id, { isApproved: true }, { new: true });
    if (!updated) throw new NotFoundException('Avaliação não encontrada.');
    return updated;
  }

  async reject(id: string): Promise<void> {
    const deleted = await this.model.findByIdAndDelete(id);
    if (!deleted) throw new NotFoundException('Avaliação não encontrada.');
  }

  async getProductStats(productId: string): Promise<{ average: number; count: number }> {
    const result = await this.model.aggregate<{ average: number; count: number }>([
      { $match: { productId, isApproved: true } },
      { $group: { _id: null, average: { $avg: '$rating' }, count: { $sum: 1 } } },
    ]);
    if (!result.length) return { average: 0, count: 0 };
    return { average: Math.round(result[0].average * 10) / 10, count: result[0].count };
  }
}
