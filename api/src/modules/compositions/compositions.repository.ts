import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model, Types } from 'mongoose';
import { ApiEntity, toApiEntity } from 'src/common/schema.helpers';
import {
  CompositionTemplate,
  CompositionTemplateDocument,
} from './schemas/composition-template.schema';
import {
  CompositionVersion,
  CompositionVersionDocument,
  RecipeLine,
} from './schemas/composition-version.schema';

@Injectable()
export class CompositionsRepository {
  constructor(
    @InjectModel(CompositionTemplate.name)
    private readonly templates: Model<CompositionTemplateDocument>,
    @InjectModel(CompositionVersion.name)
    private readonly versions: Model<CompositionVersionDocument>,
  ) {}

  async findAllPaginated(
    page: number,
    limit: number,
  ): Promise<{ items: ApiEntity<CompositionTemplate>[]; total: number }> {
    const [documents, total] = await Promise.all([
      this.templates
        .find({})
        .sort({ updatedAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      this.templates.countDocuments({}),
    ]);
    return { items: documents.map(toApiEntity), total };
  }

  findTemplateById(
    id: string,
    session?: ClientSession,
  ): Promise<CompositionTemplateDocument | null> {
    if (!Types.ObjectId.isValid(id)) return Promise.resolve(null);
    return this.templates.findById(id).session(session ?? null).exec();
  }

  findTemplateByVariantId(
    variantId: string,
    session?: ClientSession,
  ): Promise<CompositionTemplateDocument | null> {
    return this.templates
      .findOne({ variantId })
      .session(session ?? null)
      .exec();
  }

  findVersionById(
    id: string | Types.ObjectId | null,
    session?: ClientSession,
  ): Promise<CompositionVersionDocument | null> {
    if (!id || !Types.ObjectId.isValid(String(id))) return Promise.resolve(null);
    return this.versions.findById(id).session(session ?? null).exec();
  }

  async createTemplate(
    data: Pick<CompositionTemplate, 'productId' | 'variantId'>,
    session?: ClientSession,
  ): Promise<CompositionTemplateDocument> {
    const [created] = await this.templates.create(
      [{ ...data, status: 'active', revision: 1 }],
      { session },
    );
    return created;
  }

  async createVersion(
    data: Pick<
      CompositionVersion,
      'templateId' | 'version' | 'state' | 'lines' | 'publishedAt'
    >,
    session?: ClientSession,
  ): Promise<CompositionVersionDocument> {
    const [created] = await this.versions.create([data], { session });
    return created;
  }

  setInitialDraft(
    templateId: string,
    draftVersionId: string,
    session?: ClientSession,
  ): Promise<CompositionTemplateDocument | null> {
    return this.templates
      .findByIdAndUpdate(
        templateId,
        { $set: { draftVersionId: new Types.ObjectId(draftVersionId) } },
        { new: true, session },
      )
      .exec();
  }

  /** Reserva a revisão para uma escrita concorrente. */
  claimRevision(
    templateId: string,
    expectedRevision: number,
    session?: ClientSession,
  ): Promise<CompositionTemplateDocument | null> {
    if (!Types.ObjectId.isValid(templateId)) return Promise.resolve(null);
    return this.templates
      .findOneAndUpdate(
        { _id: templateId, status: 'active', revision: expectedRevision },
        { $inc: { revision: 1 } },
        { new: true, session },
      )
      .exec();
  }

  replaceDraftLines(
    versionId: string | Types.ObjectId,
    lines: RecipeLine[],
    session?: ClientSession,
  ): Promise<CompositionVersionDocument | null> {
    return this.versions
      .findOneAndUpdate(
        { _id: versionId, state: 'draft' },
        { $set: { lines } },
        { new: true, runValidators: true, session },
      )
      .exec();
  }

  publishDraft(
    versionId: string | Types.ObjectId,
    publishedAt: Date,
    session?: ClientSession,
  ): Promise<CompositionVersionDocument | null> {
    return this.versions
      .findOneAndUpdate(
        { _id: versionId, state: 'draft' },
        { $set: { state: 'published', publishedAt } },
        { new: true, runValidators: true, session },
      )
      .exec();
  }

  advanceVersions(
    templateId: string,
    publishedVersionId: string,
    draftVersionId: string,
    session?: ClientSession,
  ): Promise<CompositionTemplateDocument | null> {
    return this.templates
      .findByIdAndUpdate(
        templateId,
        {
          $set: {
            publishedVersionId: new Types.ObjectId(publishedVersionId),
            draftVersionId: new Types.ObjectId(draftVersionId),
          },
        },
        { new: true, session },
      )
      .exec();
  }

  archive(
    templateId: string,
    session?: ClientSession,
  ): Promise<CompositionTemplateDocument | null> {
    return this.templates
      .findByIdAndUpdate(
        templateId,
        { $set: { status: 'archived' } },
        { new: true, session },
      )
      .exec();
  }
}

