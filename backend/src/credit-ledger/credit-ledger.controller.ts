import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';

import type { AuthUser } from '../common/auth-user';
import { CurrentUser, RequirePermissions } from '../common/decorators';
import { CreditLedgerService } from './credit-ledger.service';
import {
  AddOpeningBalanceDto,
  LedgerOverviewQuery,
  ListEntriesQuery,
  ListPaymentsQuery,
  RecordPaymentDto,
  ReverseEntryDto,
} from './dto/credit-ledger.dto';

/**
 * Module 12 — Customer Credit / Udhaar. All routes start with /api/credit-ledger.
 * Every route needs "credit.view" (Owner, Manager, Cashier, Accountant), the same permission
 * the frontend uses for the Credit Ledger page. Opening balances and reversals also need
 * "payments.view" (Owner, Manager, Accountant), so a cashier can take payments but not undo them.
 * There is no edit or delete: a mistake is reversed with a reason.
 */
@RequirePermissions('credit.view')
@Controller('credit-ledger')
export class CreditLedgerController {
  constructor(private readonly ledger: CreditLedgerService) {}

  /** GET /api/credit-ledger?search=&filter=owing|overdue|over-limit — customers with credit + receivable totals. */
  @Get()
  overview(@Query() query: LedgerOverviewQuery) {
    return this.ledger.overview(query);
  }

  /** GET /api/credit-ledger/entries?customerId= — every ledger line, oldest first. */
  @Get('entries')
  entries(@Query() query: ListEntriesQuery) {
    return this.ledger.entries(query);
  }

  /** GET /api/credit-ledger/payments?customerId=&method=&from=&to=&limit= — payment history, newest first. */
  @Get('payments')
  payments(@Query() query: ListPaymentsQuery) {
    return this.ledger.payments(query);
  }

  /** GET /api/credit-ledger/customers/:id — printable statement with running balance and open invoices. */
  @Get('customers/:id')
  statement(@Param('id', ParseUUIDPipe) id: string) {
    return this.ledger.statement(id);
  }

  /** POST /api/credit-ledger/payments — record a full or partial payment. */
  @Post('payments')
  recordPayment(@Body() dto: RecordPaymentDto, @CurrentUser() user: AuthUser) {
    return this.ledger.recordPayment(dto, user);
  }

  /** POST /api/credit-ledger/opening-balances — balance carried from the old register. */
  @RequirePermissions('credit.view', 'payments.view')
  @Post('opening-balances')
  addOpeningBalance(@Body() dto: AddOpeningBalanceDto, @CurrentUser() user: AuthUser) {
    return this.ledger.addOpeningBalance(dto, user);
  }

  /** POST /api/credit-ledger/entries/:id/reverse — undo a wrong payment or opening balance. */
  @RequirePermissions('credit.view', 'payments.view')
  @Post('entries/:id/reverse')
  reverse(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ReverseEntryDto, @CurrentUser() user: AuthUser) {
    return this.ledger.reverse(id, dto, user);
  }
}