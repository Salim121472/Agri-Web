import { Module } from '@nestjs/common';

import { CreditLedgerModule } from '../credit-ledger/credit-ledger.module';
import { CustomersController } from './customers.controller';
import { CustomersService } from './customers.service';

/**
 * Module 10 — Customer Management. CustomersService is exported for POS & Sales (Module 11).
 * Uses CreditLedgerService (Module 12) for each customer's outstanding balance and next due date.
 */
@Module({
  imports: [CreditLedgerModule],
  controllers: [CustomersController],
  providers: [CustomersService],
  exports: [CustomersService],
})
export class CustomersModule {}