import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';

import type { AuthUser } from '../common/auth-user';
import { CurrentUser, RequirePermissions } from '../common/decorators';
import { CancelPurchaseDto, CreatePurchaseDto, ListPurchasesQuery, UpdatePurchaseDto } from './dto/purchases.dto';
import { PurchasesService } from './purchases.service';

/**
 * Module 9 — Purchasing. All routes start with /api/purchases.
 * Every route needs "purchases.view" (Owner, Manager, Accountant), the same permission
 * the frontend uses for the Purchases pages.
 * There is no delete: drafts are cancelled, and received stock goes back with a supplier return (Module 14).
 */
@RequirePermissions('purchases.view')
@Controller('purchases')
export class PurchasesController {
  constructor(private readonly purchases: PurchasesService) {}

  /** GET /api/purchases?search=&status=&paymentStatus=&supplierId=&productId=&from=&to= — purchase list. */
  @Get()
  list(@Query() query: ListPurchasesQuery) {
    return this.purchases.list(query);
  }

  /** GET /api/purchases/next-number — the number the next new purchase will get. */
  @Get('next-number')
  nextNumber() {
    return this.purchases.nextNumber();
  }

  /** GET /api/purchases/:id — one purchase with its lines and totals. */
  @Get(':id')
  details(@Param('id', ParseUUIDPipe) id: string) {
    return this.purchases.details(id);
  }

  /** POST /api/purchases — save a new purchase as a Draft (no stock yet). */
  @Post()
  create(@Body() dto: CreatePurchaseDto, @CurrentUser() user: AuthUser) {
    return this.purchases.create(dto, user);
  }

  /** PATCH /api/purchases/:id — edit a Draft (send only the fields that change; `items` replaces all lines). */
  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePurchaseDto) {
    return this.purchases.update(id, dto);
  }

  /** POST /api/purchases/:id/receive — receive a Draft: creates the batches and adds the stock. */
  @Post(':id/receive')
  receive(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.purchases.receive(id, user);
  }

  /** POST /api/purchases/:id/cancel — cancel a Draft (the record is kept). */
  @Post(':id/cancel')
  cancel(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelPurchaseDto, @CurrentUser() user: AuthUser) {
    return this.purchases.cancel(id, dto, user);
  }
}