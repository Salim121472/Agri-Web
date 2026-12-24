import { Module } from '@nestjs/common';

import { InventoryModule } from '../inventory/inventory.module';
import { ProductsModule } from '../products/products.module';
import { StorefrontController } from './storefront.controller';
import { StorefrontService } from './storefront.service';

/**
 * Module 20 — Public Website & Product Catalog.
 * Only reads through the product and inventory services, so those modules did not change.
 */
@Module({
  imports: [ProductsModule, InventoryModule],
  controllers: [StorefrontController],
  providers: [StorefrontService],
})
export class StorefrontModule {}