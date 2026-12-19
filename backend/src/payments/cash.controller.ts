import { Body, Controller, Get, Post, Query } from '@nestjs/common';

import type { AuthUser } from '../common/auth-user';
import { CurrentUser, RequirePermissions } from '../common/decorators';
import { CashService } from './cash.service';
import { CashDayQuery, CashTransactionsQuery, CloseCashDayDto } from './dto/payments.dto';

/**
 * Module 13 — Payments & Cash. All routes start with /api/cash.
 * Every route needs "payments.view" (Owner, Manager, Accountant), the same permission the
 * frontend uses for the Payments & Cash and Close Cash Day pages.
 */
@RequirePermissions('payments.view')
@Controller('cash')
export class CashController {
  constructor(private readonly cash: CashService) {}

  /** GET /api/cash?date= — daily cash summary (opening, in, out, expected till, receipts) and the day's movements. */
  @Get()
  day(@Query() query: CashDayQuery) {
    return this.cash.day(query);
  }

  /** GET /api/cash/transactions?from=&to=&method=&type= — money in and out, newest first. */
  @Get('transactions')
  transactions(@Query() query: CashTransactionsQuery) {
    return this.cash.transactions(query);
  }

  /** GET /api/cash/closures — closed days, newest first. */
  @Get('closures')
  closures() {
    return this.cash.closures();
  }

  /** POST /api/cash/closures — close a cash day with the counted till. */
  @Post('closures')
  close(@Body() dto: CloseCashDayDto, @CurrentUser() user: AuthUser) {
    return this.cash.close(dto, user);
  }
}