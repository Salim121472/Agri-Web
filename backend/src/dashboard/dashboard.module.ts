import { Module } from '@nestjs/common';

import { BatchesModule } from '../batches/batches.module';
import { CreditLedgerModule } from '../credit-ledger/credit-ledger.module';
import { InventoryModule } from '../inventory/inventory.module';
import { PaymentsModule } from '../payments/payments.module';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';

/**
 * Module 16 — Dashboard: the owner's daily overview.
 * It has no table of its own: it reads sales (11) and uses the batches (6), inventory (7),
 * credit ledger (12) and supplier payments (13) services.
 */
@Module({
  imports: [BatchesModule, InventoryModule, CreditLedgerModule, PaymentsModule],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}