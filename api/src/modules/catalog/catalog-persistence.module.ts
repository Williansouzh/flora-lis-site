import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CategoriesRepository } from './categories.repository';
import { CollectionProductsRepository } from './collection-products.repository';
import { CollectionsRepository } from './collections.repository';
import { Category, CategorySchema } from './schemas/category.schema';
import {
  CollectionProduct,
  CollectionProductSchema,
} from './schemas/collection-product.schema';
import { Collection, CollectionSchema } from './schemas/collection.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Category.name, schema: CategorySchema },
      { name: Collection.name, schema: CollectionSchema },
      { name: CollectionProduct.name, schema: CollectionProductSchema },
    ]),
  ],
  providers: [
    CategoriesRepository,
    CollectionsRepository,
    CollectionProductsRepository,
  ],
  exports: [
    CategoriesRepository,
    CollectionsRepository,
    CollectionProductsRepository,
  ],
})
export class CatalogPersistenceModule {}

