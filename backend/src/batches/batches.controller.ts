import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';

import type { AuthUser } from '../common/auth-user';
import { CurrentUser, RequirePermissions } from '../common/decorators';
import { BatchesService } from './batches.service';
import { CreateOpeningBatchDto, ExpiryAlertsQuery, ListBatchesQuery, StockQuery } from './dto/batches.dto';

/**
 * Module 6 — Batches & Expiry (staff). All routes start with /api/batches.
 * The batch screens need "inventory.view" (Owner, Manager, Inventory Staff).
 * Stock totals and the FEFO order need only "products.view" (every role), because
 * the POS and product screens show them too. Unit cost is only sent to roles with
 * "products.cost". There is no delete: batches keep their stock history.
 */
@Controller('batches')
export class BatchesController {
  constructor(private readonly batches: BatchesService) {}

  /** GET /api/batches?productId=&status=&hideEmpty= — Batches & expiry list. */
  @RequirePermissions('inventory.view')
  @Get()
  list(@Query() query: ListBatchesQuery, @CurrentUser() user: AuthUser) {
    return this.batches.list(query, user);
  }

  /** GET /api/batches/stock?productId= — onHand / sellable / expired stock per product. */
  @RequirePermissions('products.view')
  @Get('stock')
  stock(@Query() query: StockQuery) {
    return this.batches.stock(query);
  }

  /** GET /api/batches/expiry-alerts?days= — expired and expiring batches that still have stock. */
  @RequirePermissions('inventory.view')
  @Get('expiry-alerts')
  expiryAlerts(@Query() query: ExpiryAlertsQuery, @CurrentUser() user: AuthUser) {
    return this.batches.expiryAlerts(query, user);
  }

  /** GET /api/batches/fefo/:productId — sellable batches of one product in FEFO order (first = sold next). */
  @RequirePermissions('products.view')
  @Get('fefo/:productId')
  fefo(@Param('productId', ParseUUIDPipe) productId: string, @CurrentUser() user: AuthUser) {
    return this.batches.fefo(productId, user);
  }

  /** GET /api/batches/:id — one batch with its balance. */
  @RequirePermissions('inventory.view')
  @Get(':id')
  details(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.batches.details(id, user);
  }

  /** POST /api/batches — Add opening stock batch (creates the batch and its OPENING_STOCK ledger row). */
  @RequirePermissions('inventory.view')
  @Post()
  createOpening(@Body() dto: CreateOpeningBatchDto, @CurrentUser() user: AuthUser) {
    return this.batches.createOpening(dto, user);
  }
}