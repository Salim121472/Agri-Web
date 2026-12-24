import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';

import type { AuthUser } from '../common/auth-user';
import { CurrentUser, RequirePermissions } from '../common/decorators';
import { CreateExpenseDto, ExpenseSummaryQuery, ListExpensesQuery, ReverseExpenseDto } from './dto/expenses.dto';
import { ExpensesService } from './expenses.service';

/**
 * Module 15 — Expenses. All routes start with /api/expenses.
 * Every route needs "expenses.view" (Owner, Manager, Accountant), the same permission the
 * frontend uses for the Expenses pages. There is no edit or delete: a mistake is reversed.
 */
@RequirePermissions('expenses.view')
@Controller('expenses')
export class ExpensesController {
  constructor(private readonly expenses: ExpensesService) {}

  /** GET /api/expenses?search=&month=&category=&paidVia=&from=&to=&includeReversed=&limit= — newest first. */
  @Get()
  list(@Query() query: ListExpensesQuery) {
    return this.expenses.list(query);
  }

  /** GET /api/expenses/summary?month= — monthly total, count, largest category and totals per category. */
  @Get('summary')
  summary(@Query() query: ExpenseSummaryQuery) {
    return this.expenses.summary(query);
  }

  /** GET /api/expenses/:id */
  @Get(':id')
  details(@Param('id', ParseUUIDPipe) id: string) {
    return this.expenses.details(id);
  }

  /** POST /api/expenses — record an expense. */
  @Post()
  create(@Body() dto: CreateExpenseDto, @CurrentUser() user: AuthUser) {
    return this.expenses.create(dto, user);
  }

  /** POST /api/expenses/:id/reverse — undo a wrong expense (kept in the history). */
  @Post(':id/reverse')
  reverse(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ReverseExpenseDto, @CurrentUser() user: AuthUser) {
    return this.expenses.reverse(id, dto, user);
  }
}