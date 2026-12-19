import { Module } from '@nestjs/common';

import { CreditLedgerController } from './credit-ledger.controller';
import { CreditLedgerService } from './credit-ledger.service';

/**
 * Module 12 — Customer Credit / Udhaar.
 * CreditLedgerService is exported so Customers (Module 10) show the same balance and due date,
 * and POS (Module 11) checks the credit limit against the same balance (payments included).
 */
@Module({
  controllers: [CreditLedgerController],
  providers: [CreditLedgerService],
  exports: [CreditLedgerService],
})
export class CreditLedgerModule {}