import { Module } from '@nestjs/common';

import { PurchasesController } from './purchases.controller';
import { PurchasesService } from './purchases.service';

/**
 * Module 9 — Purchasing.
 * PurchasesService is exported for later modules: supplier payments (13), supplier returns (14),
 * dashboard (16) and reports (17).
 */
@Module({
  controllers: [PurchasesController],
  providers: [PurchasesService],
  exports: [PurchasesService],
})
export class PurchasesModule {}