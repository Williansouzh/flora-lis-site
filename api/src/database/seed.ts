import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { getModelToken } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import * as bcrypt from 'bcryptjs';
import { AppModule } from '../app.module';
import { Product, ProductDocument } from '../modules/products/schemas/product.schema';
import { Event, EventDocument } from '../modules/events/schemas/event.schema';
import {
  AdminUser,
  AdminUserDocument,
} from '../modules/users/schemas/admin-user.schema';
import { productSeeds, eventSeeds } from './seed-data';

/**
 * Popula o banco com produtos, eventos e o admin inicial. Idempotente: limpa
 * produtos/eventos e cria o admin apenas se ainda não existir.
 * Uso: `npm run seed`.
 */
async function seed() {
  const logger = new Logger('Seed');
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });

  try {
    const config = app.get(ConfigService);
    const productModel = app.get<Model<ProductDocument>>(
      getModelToken(Product.name),
    );
    const eventModel = app.get<Model<EventDocument>>(getModelToken(Event.name));
    const adminModel = app.get<Model<AdminUserDocument>>(
      getModelToken(AdminUser.name),
    );

    await productModel.deleteMany({});
    await productModel.insertMany(productSeeds);
    logger.log(`${productSeeds.length} produtos inseridos.`);

    await eventModel.deleteMany({});
    await eventModel.insertMany(eventSeeds);
    logger.log(`${eventSeeds.length} eventos inseridos.`);

    const email = config.get<string>('seedAdminEmail') as string;
    const existing = await adminModel.findOne({ email });
    if (existing) {
      logger.log(`Admin "${email}" já existe — mantido.`);
    } else {
      const password = config.get<string>('seedAdminPassword') as string;
      const passwordHash = await bcrypt.hash(password, 10);
      await adminModel.create({
        name: 'Lis Andrade',
        email,
        passwordHash,
        role: 'master',
      });
      logger.log(`Admin criado: ${email} (senha definida via SEED_ADMIN_PASSWORD).`);
    }

    logger.log('Seed concluído com sucesso. 🌸');
  } catch (err) {
    new Logger('Seed').error('Falha no seed', err as Error);
    process.exitCode = 1;
  } finally {
    await app.close();
  }
}

void seed();
