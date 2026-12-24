import { Module } from '@nestjs/common';

import { BatchesModule } from '../batches/batches.module';
import { CreditLedgerModule } from '../credit-ledger/credit-ledger.module';
import { InventoryModule } from '../inventory/inventory.module';
import { PaymentsModule } from '../payments/payments.module';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';

/**
 * Module 17 — Reports & Exports: 11 reports with filters, as data, Excel or PDF.
 * It has no table of its own: it reads the records of the other modules.
 */
@Module({
  imports: [BatchesModule, InventoryModule, CreditLedgerModule, PaymentsModule],
  controllers: [ReportsController],
  providers: [ReportsService],
})
export class ReportsModule {}