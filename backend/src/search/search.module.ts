import { Module } from '@nestjs/common';

import { CategoriesModule } from '../categories/categories.module';
import { InventoryModule } from '../inventory/inventory.module';
import { ProductsModule } from '../products/products.module';
import { SettingsModule } from '../settings/settings.module';
import { PublicSearchController } from './public-search.controller';
import { SearchController } from './search.controller';
import { SearchService } from './search.service';

/**
 * Module 21 — Search & Filtering.
 * Only reads through the product, category, inventory and settings services, so those modules did not change.
 */
@Module({
  imports: [ProductsModule, CategoriesModule, InventoryModule, SettingsModule],
  controllers: [SearchController, PublicSearchController],
  providers: [SearchService],
})
export class SearchModule {}