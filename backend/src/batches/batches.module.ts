import { Module } from '@nestjs/common';

import { BatchesController } from './batches.controller';
import { BatchesService } from './batches.service';

/**
 * Module 6 — Batch & Expiry Management.
 * BatchesService is exported for later modules: inventory (7), purchases (9), POS (11) and returns (14)
 * use getProductStock() and allocateFefo().
 */
@Module({
  controllers: [BatchesController],
  providers: [BatchesService],
  exports: [BatchesService],
})
export class BatchesModule {}