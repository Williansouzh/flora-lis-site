import { Logger } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { NestFactory } from '@nestjs/core';
import { Model, Types } from 'mongoose';
import { AppModule } from '../app.module';
import { runWithTenant, tenantStoreOf } from '../common/tenant-context';
import { SettingsService } from '../modules/settings/settings.service';
import {
  Settings,
  SettingsDocument,
} from '../modules/settings/schemas/settings.schema';
import {
  Tenant,
  TenantDocument,
} from '../modules/tenants/schemas/tenant.schema';

const logger = new Logger('RotateSettingsSecrets');

/**
 * Recifra todas as credenciais existentes com SETTINGS_ENCRYPTION_KEY.
 *
 * Use após colocar a chave antiga em SETTINGS_ENCRYPTION_PREVIOUS_KEYS. O
 * SettingsService faz compare-and-swap, então concorrência com uma alteração
 * pelo painel não sobrescreve o valor mais novo.
 */
async function rotate(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule);
  try {
    const settingsModel = app.get<Model<SettingsDocument>>(
      getModelToken(Settings.name),
    );
    const tenantModel = app.get<Model<TenantDocument>>(
      getModelToken(Tenant.name),
    );
    const settingsService = app.get(SettingsService);
    const cursor = settingsModel
      .find({
        mercadoPagoAccessToken: { $nin: ['', null] },
      })
      .select({ tenantId: 1 })
      .setOptions({ skipTenantScope: true })
      .lean()
      .cursor();

    let rotated = 0;
    let missingTenants = 0;
    for await (const rawSettings of cursor) {
      const tenantId = (rawSettings as unknown as { tenantId?: Types.ObjectId })
        .tenantId;
      if (!tenantId) continue;

      const tenant = await tenantModel.findById(tenantId).exec();
      if (!tenant) {
        missingTenants += 1;
        continue;
      }

      await runWithTenant(tenantStoreOf(tenant), () =>
        settingsService.getMercadoPagoAccessToken(),
      );
      rotated += 1;
    }

    logger.log(
      `Rotação concluída: ${rotated} credencial(is), ${missingTenants} tenant(s) ausente(s).`,
    );
  } finally {
    await app.close();
  }
}

void rotate().catch((error: unknown) => {
  logger.error(
    'Rotação abortada; mantenha as chaves anteriores configuradas.',
    error instanceof Error ? error.stack : String(error),
  );
  process.exitCode = 1;
});
