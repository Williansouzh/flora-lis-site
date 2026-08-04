import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ApiEntity, toApiEntity } from 'src/common/schema.helpers';
import { MailService } from '../mail/mail.service';
import { SettingsService } from '../settings/settings.service';
import { CreateCustomOrderRequestDto } from './dto/create-custom-order-request.dto';
import { UpdateCustomOrderRequestDto } from './dto/update-custom-order-request.dto';
import {
  CustomOrderRequest,
  CustomOrderRequestDocument,
  CustomOrderStatus,
} from './schemas/custom-order-request.schema';

@Injectable()
export class CustomOrdersService {
  private readonly logger = new Logger(CustomOrdersService.name);

  constructor(
    @InjectModel(CustomOrderRequest.name)
    private readonly model: Model<CustomOrderRequestDocument>,
    private readonly mail: MailService,
    private readonly settings: SettingsService,
  ) {}

  async create(dto: CreateCustomOrderRequestDto): Promise<CustomOrderRequestDocument> {
    const request = await this.model.create({
      customerName: dto.customerName,
      customerPhone: dto.customerPhone,
      customerEmail: dto.customerEmail ?? '',
      occasion: dto.occasion ?? null,
      containerType: dto.containerType,
      size: dto.size,
      colorPalette: dto.colorPalette ?? [],
      flowerPreferences: dto.flowerPreferences ?? [],
      ribbon: dto.ribbon ?? '',
      cardMessage: dto.cardMessage ?? '',
      budgetRange: dto.budgetRange ?? null,
      desiredDate: dto.desiredDate ? new Date(dto.desiredDate) : null,
      notes: dto.notes ?? '',
      status: 'pending',
      quotedPrice: null,
      adminNotes: '',
    });

    // Best-effort: a loja é avisada por email, mas a solicitação já foi salva
    // e aparece no painel mesmo sem SMTP configurado ou se o envio falhar.
    void this.notifyStore(request).catch((err) => {
      this.logger.warn('Falha ao notificar a loja sobre pedido personalizado.', err);
    });

    return request;
  }

  private async notifyStore(request: CustomOrderRequestDocument): Promise<void> {
    const emails = await this.settings.getAlertEmails();
    if (emails.length === 0) return;
    for (const email of emails) {
      await this.mail.sendCustomOrderRequest(email, {
        customerName: request.customerName,
        customerPhone: request.customerPhone,
        occasion: request.occasion,
        containerType: request.containerType,
        size: request.size,
        budgetRange: request.budgetRange,
        desiredDate: request.desiredDate,
        notes: request.notes,
      });
    }
  }

  async findAll(
    page = 1,
    limit = 20,
    status?: CustomOrderStatus,
  ): Promise<{ items: ApiEntity<CustomOrderRequest>[]; total: number }> {
    const query = status ? { status } : {};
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

  async findById(id: string): Promise<CustomOrderRequestDocument> {
    const request = await this.model.findById(id);
    if (!request) throw new NotFoundException('Solicitação não encontrada.');
    return request;
  }

  async update(
    id: string,
    dto: UpdateCustomOrderRequestDto,
  ): Promise<CustomOrderRequestDocument> {
    const update: Partial<CustomOrderRequest> = {};
    if (dto.status !== undefined) update.status = dto.status;
    if (dto.quotedPrice !== undefined) update.quotedPrice = dto.quotedPrice;
    if (dto.adminNotes !== undefined) update.adminNotes = dto.adminNotes;

    const updated = await this.model.findByIdAndUpdate(id, update, { new: true });
    if (!updated) throw new NotFoundException('Solicitação não encontrada.');
    return updated;
  }
}
