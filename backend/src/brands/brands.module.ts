import { Module } from '@nestjs/common';

import { BrandsController } from './brands.controller';
import { BrandsService } from './brands.service';
import { ManufacturersController } from './manufacturers.controller';
import { PublicBrandsController } from './public-brands.controller';

/** Module 4 — Brands & Manufacturers. BrandsService is exported for Module 5 (products). */
@Module({
  controllers: [BrandsController, ManufacturersController, PublicBrandsController],
  providers: [BrandsService],
  exports: [BrandsService],
})
export class BrandsModule {}