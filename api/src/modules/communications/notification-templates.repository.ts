import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  DEFAULT_TEMPLATES,
  NotificationTemplate,
  NotificationTemplateDocument,
  NotificationTemplateKey,
} from './schemas/notification-template.schema';

@Injectable()
export class NotificationTemplatesRepository {
  constructor(
    @InjectModel(NotificationTemplate.name)
    private readonly model: Model<NotificationTemplateDocument>,
  ) {}

  /** Versão em uso da chave; a v1 padrão nasce na primeira consulta. */
  async active(
    key: NotificationTemplateKey,
  ): Promise<NotificationTemplateDocument> {
    const existing = await this.model.findOne({ key, active: true }).exec();
    if (existing) return existing;
    try {
      const [created] = await this.model.create([
        { key, version: 1, ...DEFAULT_TEMPLATES[key], source: 'default' },
      ]);
      return created;
    } catch (err) {
      if ((err as { code?: number }).code !== 11000) throw err;
      const raced = await this.model.findOne({ key, active: true }).exec();
      if (!raced) throw err;
      return raced;
    }
  }

  /** Versão exata usada por uma notificação já criada. */
  find(
    key: NotificationTemplateKey,
    version: number,
  ): Promise<NotificationTemplateDocument | null> {
    return this.model.findOne({ key, version }).exec();
  }

  versions(key: NotificationTemplateKey) {
    return this.model.find({ key }).sort({ version: -1 }).limit(50).exec();
  }

  /**
   * Publica a próxima versão e desativa a anterior. A anterior **permanece**:
   * é ela que explica o texto das notificações já enviadas.
   */
  async publish(
    key: NotificationTemplateKey,
    data: { subject: string; body: string },
    publishedBy: string | null,
  ): Promise<NotificationTemplateDocument> {
    const current = await this.active(key);
    await this.model
      .updateOne({ _id: current.id }, { $set: { active: false } })
      .exec();
    try {
      const [created] = await this.model.create([
        {
          key,
          version: current.version + 1,
          subject: data.subject,
          body: data.body,
          source: 'store',
          active: true,
          publishedBy,
          publishedAt: new Date(),
        },
      ]);
      return created;
    } catch (err) {
      // Perdeu a corrida: alguém já publicou a versão seguinte. Reativar a
      // anterior produziria duas versões ativas — devolvemos a vencedora. Se
      // não houver vencedora, a desativação acima é desfeita: nunca deixamos a
      // chave sem versão em uso.
      if ((err as { code?: number }).code !== 11000) throw err;
      const winner = await this.model.findOne({ key, active: true }).exec();
      if (winner) return winner;
      await this.model
        .updateOne({ _id: current.id }, { $set: { active: true } })
        .exec();
      throw err;
    }
  }
}
