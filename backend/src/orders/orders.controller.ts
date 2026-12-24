import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';

import type { AuthUser } from '../common/auth-user';
import { CurrentUser, RequirePermissions } from '../common/decorators';
import { CancelOrderDto, ListOrdersQuery, PackOrderDto, RecordOrderPaymentDto, ReturnOrderDto, UpdateOrderStatusDto } from './dto/orders.dto';
import { FulfillmentService } from './fulfillment.service';
import { OrdersService } from './orders.service';

/**
 * Modules 22 and 23 — Online orders for staff. All routes start with /api/orders.
 * They need "orders.view" (Owner, Manager, Cashier), the same permission the frontend uses for
 * the Orders page. Returning a delivered order reverses its sale, so it also needs "sales.cancel"
 * (Owner, Manager). There is no edit or delete: a wrong order is cancelled.
 */
@Controller('orders')
export class OrdersController {
  constructor(
    private readonly orders: OrdersService,
    private readonly fulfillment: FulfillmentService,
  ) {}

  /** GET /api/orders?search=&status=&from=&to=&limit= — online orders, newest first. */
  @RequirePermissions('orders.view')
  @Get()
  list(@Query() query: ListOrdersQuery) {
    return this.orders.list(query);
  }

  /** GET /api/orders/reserved-stock — units held for open orders. For every role that sees products. */
  @RequirePermissions('products.view')
  @Get('reserved-stock')
  reservedStock() {
    return this.orders.reservedStock();
  }

  /** GET /api/orders/:id — one order with its status history. */
  @RequirePermissions('orders.view')
  @Get(':id')
  details(@Param('id', ParseUUIDPipe) id: string) {
    return this.orders.details(id);
  }

  /** POST /api/orders/:id/cancel — cancel with a reason. The reserved units can be sold again at once. */
  @RequirePermissions('orders.view')
  @Post(':id/cancel')
  cancel(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelOrderDto, @CurrentUser() user: AuthUser) {
    return this.orders.cancel(id, dto, user);
  }

  // ─── Module 23: fulfillment ──────────────────────────────────────────────

  /** POST /api/orders/:id/status — the next step: Confirmed, Preparing, Ready for Pickup, Shipped or Delivered. */
  @RequirePermissions('orders.view')
  @Post(':id/status')
  updateStatus(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateOrderStatusDto, @CurrentUser() user: AuthUser) {
    return this.fulfillment.updateStatus(id, dto, user);
  }

  /** POST /api/orders/:id/packed — tick or untick the picking and packing check. */
  @RequirePermissions('orders.view')
  @Post(':id/packed')
  setPacked(@Param('id', ParseUUIDPipe) id: string, @Body() dto: PackOrderDto, @CurrentUser() user: AuthUser) {
    return this.fulfillment.setPacked(id, dto, user);
  }

  /** POST /api/orders/:id/payment — a bank transfer or online payment arrived. */
  @RequirePermissions('orders.view')
  @Post(':id/payment')
  recordPayment(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RecordOrderPaymentDto, @CurrentUser() user: AuthUser) {
    return this.fulfillment.recordPayment(id, dto, user);
  }

  /** POST /api/orders/:id/return — a delivered order came back: stock and money are reversed. */
  @RequirePermissions('orders.view', 'sales.cancel')
  @Post(':id/return')
  returnOrder(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ReturnOrderDto, @CurrentUser() user: AuthUser) {
    return this.fulfillment.returnOrder(id, dto, user);
  }
}