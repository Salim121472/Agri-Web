import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';

import type { AuthUser } from '../common/auth-user';
import { CurrentUser, RequirePermissions } from '../common/decorators';
import { CancelSaleDto, CreateSaleDto, ListSalesQuery } from './dto/sales.dto';
import { SalesService } from './sales.service';

/**
 * Module 11 — POS & Sales. All routes start with /api/sales.
 * Every route needs "pos.use" (Owner, Manager, Cashier), the same permission the frontend
 * uses for the POS / Sales pages. Cancelling also needs "sales.cancel" (Owner, Manager).
 * There is no delete or edit: a wrong sale is cancelled (stock goes back) and sold again.
 */
@RequirePermissions('pos.use')
@Controller('sales')
export class SalesController {
  constructor(private readonly sales: SalesService) {}

  /** GET /api/sales?search=&status=&paymentMethod=&customerId=&from=&to=&limit= — sales history, newest first. */
  @Get()
  list(@Query() query: ListSalesQuery, @CurrentUser() user: AuthUser) {
    return this.sales.list(query, user);
  }

  /** GET /api/sales/:id — one sale with everything the receipt / invoice needs. */
  @Get(':id')
  details(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.sales.details(id, user);
  }

  /** POST /api/sales — complete a sale: stock is taken FEFO and the invoice number is given. */
  @Post()
  create(@Body() dto: CreateSaleDto, @CurrentUser() user: AuthUser) {
    return this.sales.create(dto, user);
  }

  /** POST /api/sales/:id/cancel — cancel a completed sale (stock goes back to the same batches). */
  @RequirePermissions('pos.use', 'sales.cancel')
  @Post(':id/cancel')
  cancel(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelSaleDto, @CurrentUser() user: AuthUser) {
    return this.sales.cancel(id, dto, user);
  }
}