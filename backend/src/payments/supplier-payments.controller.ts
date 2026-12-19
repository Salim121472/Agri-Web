import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';

import type { AuthUser } from '../common/auth-user';
import { CurrentUser, RequirePermissions } from '../common/decorators';
import { CreateSupplierPaymentDto, ListSupplierPaymentsQuery, ReverseSupplierPaymentDto } from './dto/payments.dto';
import { SupplierPaymentsService } from './supplier-payments.service';

/**
 * Module 13 — Supplier payments. All routes start with /api/supplier-payments.
 * Every route needs "payments.view" (Owner, Manager, Accountant), the same permission the
 * frontend uses for the Payments pages. There is no edit or delete: a mistake is reversed.
 */
@RequirePermissions('payments.view')
@Controller('supplier-payments')
export class SupplierPaymentsController {
  constructor(private readonly payments: SupplierPaymentsService) {}

  /** GET /api/supplier-payments?supplierId=&method=&from=&to=&limit= — payment history, newest first. */
  @Get()
  list(@Query() query: ListSupplierPaymentsQuery) {
    return this.payments.list(query);
  }

  /** GET /api/supplier-payments/payables — what the shop owes each supplier, and the total. */
  @Get('payables')
  payables() {
    return this.payments.payables();
  }

  /** GET /api/supplier-payments/:id */
  @Get(':id')
  details(@Param('id', ParseUUIDPipe) id: string) {
    return this.payments.details(id);
  }

  /** POST /api/supplier-payments — record a full or partial payment to a supplier. */
  @Post()
  create(@Body() dto: CreateSupplierPaymentDto, @CurrentUser() user: AuthUser) {
    return this.payments.create(dto, user);
  }

  /** POST /api/supplier-payments/:id/reverse — undo a wrong payment (kept in the history). */
  @Post(':id/reverse')
  reverse(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ReverseSupplierPaymentDto, @CurrentUser() user: AuthUser) {
    return this.payments.reverse(id, dto, user);
  }
}