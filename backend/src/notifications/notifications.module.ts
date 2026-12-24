import { Module } from '@nestjs/common';

import { BatchesModule } from '../batches/batches.module';
import { CreditLedgerModule } from '../credit-ledger/credit-ledger.module';
import { InventoryModule } from '../inventory/inventory.module';
import { PaymentsModule } from '../payments/payments.module';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';

/**
 * Module 18 — Notifications & Alerts: low stock, expiry, customer credit, supplier payables and
 * security alerts, with read marks and preferences per user.
 */
@Module({
  imports: [BatchesModule, InventoryModule, CreditLedgerModule, PaymentsModule],
  controllers: [NotificationsController],
  providers: [NotificationsService],
})
export class NotificationsModule {}