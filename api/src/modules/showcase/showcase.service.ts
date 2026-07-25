import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { SAFETY_LIST_LIMIT } from 'src/common/collection-limits';
import {
  CreateShowcaseItemDto,
  UpdateShowcaseItemDto,
} from './dto/showcase.dto';
import {
  ShowcaseItem,
  ShowcaseItemDocument,
} from './schemas/showcase-item.schema';

@Injectable()
export class ShowcaseService {
  constructor(
    @InjectModel(ShowcaseItem.name)
    private readonly model: Model<ShowcaseItemDocument>,
  ) {}

  /** Itens ativos para a landing (carrossel), na ordem definida. */
  findPublic(): Promise<ShowcaseItemDocument[]> {
    return this.model
      .find({ active: true })
      .sort({ order: 1, createdAt: 1 })
      .limit(SAFETY_LIST_LIMIT)
      .exec();
  }

  /** Todos os itens (gestão do superadmin). */
  findAll(): Promise<ShowcaseItemDocument[]> {
    return this.model.find().sort({ order: 1, createdAt: 1 }).exec();
  }

  create(dto: CreateShowcaseItemDto): Promise<ShowcaseItemDocument> {
    return this.model.create(dto);
  }

  async update(
    id: string,
    dto: UpdateShowcaseItemDto,
  ): Promise<ShowcaseItemDocument> {
    const updated = await this.model
      .findByIdAndUpdate(id, dto, { new: true, runValidators: true })
      .exec();
    if (!updated) throw new NotFoundException('Vitrine não encontrada.');
    return updated;
  }

  async remove(id: string): Promise<void> {
    const res = await this.model.findByIdAndDelete(id).exec();
    if (!res) throw new NotFoundException('Vitrine não encontrada.');
  }
}
