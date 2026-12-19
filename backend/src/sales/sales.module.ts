import { Module } from '@nestjs/common';

import { BatchesModule } from '../batches/batches.module';
import { SalesController } from './sales.controller';
import { SalesService } from './sales.service';

/**
 * Module 11 — POS & Sales. Uses BatchesService (Module 6) for FEFO stock allocation.
 * SalesService is exported for the credit ledger (12), returns (14), dashboard (16) and reports (17).
 */
@Module({
  imports: [BatchesModule],
  controllers: [SalesController],
  providers: [SalesService],
  exports: [SalesService],
})
export class SalesModule {}