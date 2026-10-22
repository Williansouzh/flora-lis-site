import {
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model } from 'mongoose';
import { ApiEntity, toApiEntity } from 'src/common/schema.helpers';
import { appLogSink } from './app-log.sink';
import {
  APP_LOG_LEVELS,
  AppLog,
  AppLogDocument,
  AppLogLevel,
} from './schemas/app-log.schema';

export interface AppLogFilters {
  level?: string;
  context?: string;
  tenant?: string;
  q?: string;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

@Injectable()
export class AppLogService implements OnModuleInit, OnModuleDestroy {
  constructor(
    @InjectModel(AppLog.name) private readonly model: Model<AppLogDocument>,
  ) {}

  onModuleInit(): void {
    appLogSink.attach((entries) =>
      this.model.insertMany(entries, { ordered: false }),
    );
  }

  async onModuleDestroy(): Promise<void> {
    await appLogSink.detach();
  }

  async list(
    page = 1,
    limit = 50,
    filters: AppLogFilters = {},
  ): Promise<{
    items: ApiEntity<AppLog>[];
    total: number;
    pages: number;
    contexts: string[];
  }> {
    const filter: FilterQuery<AppLogDocument> = {};
    if (APP_LOG_LEVELS.includes(filters.level as AppLogLevel)) {
      filter.level = filters.level;
    }
    if (filters.context) filter.context = filters.context;
    if (filters.tenant) filter.tenantSlug = filters.tenant.trim().toLowerCase();
    const q = filters.q?.trim().slice(0, 200);
    if (q) {
      const pattern = new RegExp(escapeRegex(q), 'i');
      filter.$or = [{ message: pattern }, { requestId: q }];
    }

    const [documents, total, contexts] = await Promise.all([
      this.model
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      this.model.countDocuments(filter),
      this.model.distinct('context', { context: { $ne: '' } }),
    ]);
    return {
      items: documents.map(toApiEntity),
      total,
      pages: Math.ceil(total / limit),
      contexts: (contexts as string[]).sort(),
    };
  }
}
