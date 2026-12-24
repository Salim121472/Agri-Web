import { Module } from '@nestjs/common';

import { ExpensesController } from './expenses.controller';
import { ExpensesService } from './expenses.service';

/**
 * Module 15 — Expenses: rent, salaries, electricity, transport and other non-product costs.
 * The service is exported for the dashboard (16) and reports (17).
 */
@Module({
  controllers: [ExpensesController],
  providers: [ExpensesService],
  exports: [ExpensesService],
})
export class ExpensesModule {}