import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { CONFIGURATION_LIST_LIMIT } from 'src/common/collection-limits';
import { SettingsService } from '../settings/settings.service';
import {
  DeliveryZone,
  DeliveryZoneDocument,
} from './schemas/delivery-zone.schema';
import {
  CreateDeliveryZoneDto,
  UpdateDeliveryZoneDto,
} from './dto/delivery-zone.dto';

export interface DeliveryQuote {
  /** Taxa em centavos. */
  fee: number;
  /** Nome da zona correspondente; null = taxa padrão da loja. */
  zoneName: string | null;
}

/** Converte "01310-100" → 1310100. */
function cepToNumber(cep: string): number {
  const digits = cep.replace(/\D/g, '');
  if (digits.length !== 8) {
    throw new BadRequestException('CEP inválido: use o formato 00000-000.');
  }
  return parseInt(digits, 10);
}

@Injectable()
export class DeliveryZonesService {
  constructor(
    @InjectModel(DeliveryZone.name)
    private readonly model: Model<DeliveryZoneDocument>,
    private readonly settings: SettingsService,
  ) {}

  findAll(): Promise<DeliveryZoneDocument[]> {
    return this.model
      .find()
      .sort({ zipStart: 1 })
      .limit(CONFIGURATION_LIST_LIMIT)
      .exec();
  }

  async create(dto: CreateDeliveryZoneDto): Promise<DeliveryZoneDocument> {
    const { zipStart, zipEnd } = this.parseRange(dto.zipStart, dto.zipEnd);
    return this.model.create({
      name: dto.name,
      zipStart,
      zipEnd,
      fee: dto.fee,
      isActive: dto.isActive ?? true,
    });
  }

  async update(id: string, dto: UpdateDeliveryZoneDto): Promise<DeliveryZoneDocument> {
    const current = await this.findByIdOrThrow(id);

    const zipStart = dto.zipStart !== undefined ? cepToNumber(dto.zipStart) : current.zipStart;
    const zipEnd = dto.zipEnd !== undefined ? cepToNumber(dto.zipEnd) : current.zipEnd;
    if (zipStart > zipEnd) {
      throw new BadRequestException('O CEP inicial deve ser menor ou igual ao final.');
    }

    const updated = await this.model
      .findByIdAndUpdate(
        id,
        {
          $set: {
            ...(dto.name !== undefined ? { name: dto.name } : {}),
            ...(dto.fee !== undefined ? { fee: dto.fee } : {}),
            ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
            zipStart,
            zipEnd,
          },
        },
        { new: true, runValidators: true },
      )
      .exec();
    if (!updated) throw new NotFoundException('Zona de entrega não encontrada.');
    return updated;
  }

  async remove(id: string): Promise<void> {
    const res = await this.model.findByIdAndDelete(id).exec();
    if (!res) throw new NotFoundException('Zona de entrega não encontrada.');
  }

  /**
   * Cota o frete para um CEP: menor taxa entre as zonas ativas que o contêm;
   * sem correspondência, taxa padrão da loja (Settings.deliveryFee).
   */
  async quote(cep: string): Promise<DeliveryQuote> {
    const zone = await this.findByZip(cep);
    if (zone) return { fee: zone.fee, zoneName: zone.name };
    return { fee: await this.settings.getDeliveryFee(), zoneName: null };
  }

  /**
   * Zona ativa que cobre o CEP (menor taxa vence a sobreposição). Exposta
   * porque a capacidade de entrega precisa da IDENTIDADE da zona, não só da
   * taxa: quem limita entregas limita por região, não por preço.
   */
  findByZip(cep: string): Promise<DeliveryZoneDocument | null> {
    const value = cepToNumber(cep);
    return this.model
      .findOne({ isActive: true, zipStart: { $lte: value }, zipEnd: { $gte: value } })
      .sort({ fee: 1 })
      .exec();
  }

  private parseRange(start: string, end: string): { zipStart: number; zipEnd: number } {
    const zipStart = cepToNumber(start);
    const zipEnd = cepToNumber(end);
    if (zipStart > zipEnd) {
      throw new BadRequestException('O CEP inicial deve ser menor ou igual ao final.');
    }
    return { zipStart, zipEnd };
  }

  private async findByIdOrThrow(id: string): Promise<DeliveryZoneDocument> {
    const zone = Types.ObjectId.isValid(id)
      ? await this.model.findById(id).exec()
      : null;
    if (!zone) throw new NotFoundException('Zona de entrega não encontrada.');
    return zone;
  }
}
