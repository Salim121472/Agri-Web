import { Module } from '@nestjs/common';

import { CashController } from './cash.controller';
import { CashService } from './cash.service';
import { SupplierPaymentsController } from './supplier-payments.controller';
import { SupplierPaymentsService } from './supplier-payments.service';

/**
 * Module 13 — Payments & Cash Management: supplier payments, money in / out,
 * daily cash summary and cash-day closing. Customer payments are in the Credit Ledger (Module 12).
 * The services are exported for expenses (15), the dashboard (16) and reports (17).
 */
@Module({
  controllers: [SupplierPaymentsController, CashController],
  providers: [SupplierPaymentsService, CashService],
  exports: [SupplierPaymentsService, CashService],
})
export class PaymentsModule {}