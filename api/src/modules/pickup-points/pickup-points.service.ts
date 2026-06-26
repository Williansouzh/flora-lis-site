import { Injectable, NotFoundException } from '@nestjs/common';
import { CreatePickupPointDto, UpdatePickupPointDto } from './dto/pickup-point.dto';
import { PickupPointDocument } from './schemas/pickup-point.schema';
import { PickupPointsRepository } from './pickup-points.repository';

@Injectable()
export class PickupPointsService {
  constructor(private readonly repo: PickupPointsRepository) {}

  findAll(onlyActive = false): Promise<PickupPointDocument[]> {
    return this.repo.findAll(onlyActive);
  }

  async findById(id: string): Promise<PickupPointDocument> {
    const point = await this.repo.findById(id);
    if (!point) throw new NotFoundException('Ponto de retirada não encontrado.');
    return point;
  }

  create(dto: CreatePickupPointDto): Promise<PickupPointDocument> {
    return this.repo.create(dto);
  }

  async update(
    id: string,
    dto: UpdatePickupPointDto,
  ): Promise<PickupPointDocument> {
    const updated = await this.repo.update(id, dto);
    if (!updated) throw new NotFoundException('Ponto de retirada não encontrado.');
    return updated;
  }

  async remove(id: string): Promise<void> {
    const ok = await this.repo.delete(id);
    if (!ok) throw new NotFoundException('Ponto de retirada não encontrado.');
  }
}
