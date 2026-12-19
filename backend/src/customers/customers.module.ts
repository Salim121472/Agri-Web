import { Module } from '@nestjs/common';

import { CustomersController } from './customers.controller';
import { CustomersService } from './customers.service';

/** Module 10 — Customer Management. CustomersService is exported for POS & Sales (Module 11) and the Credit Ledger (Module 12). */
@Module({
  controllers: [CustomersController],
  providers: [CustomersService],
  exports: [CustomersService],
})
export class CustomersModule {}