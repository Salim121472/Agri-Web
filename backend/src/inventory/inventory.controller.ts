import { Body, Controller, Get, Post, Query } from '@nestjs/common';

import type { AuthUser } from '../common/auth-user';
import { CurrentUser, RequirePermissions } from '../common/decorators';
import { CreateAdjustmentDto, ListAdjustmentsQuery, ListMovementsQuery, StockListQuery } from './dto/inventory.dto';
import { InventoryService } from './inventory.service';

/**
 * Module 7 — Inventory Management (staff). All routes start with /api/inventory.
 * Every route needs "inventory.view" (Owner, Manager, Inventory Staff), the same
 * permission the frontend uses for the Inventory pages.
 * Stock is never edited directly: every change is a movement in the stock ledger.
 * Stock by batch is in Module 6 (GET /api/batches).
 */
@RequirePermissions('inventory.view')
@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  /** GET /api/inventory/stock?productId=&state= — current stock by product. */
  @Get('stock')
  stock(@Query() query: StockListQuery) {
    return this.inventory.stock(query);
  }

  /** GET /api/inventory/low-stock — active products at or below their low-stock level. */
  @Get('low-stock')
  lowStock() {
    return this.inventory.lowStock();
  }

  /** GET /api/inventory/movements?productId=&batchId=&type=&from=&to=&limit= — movement history, newest first. */
  @Get('movements')
  movements(@Query() query: ListMovementsQuery) {
    return this.inventory.movements(query);
  }

  /** GET /api/inventory/adjustments?productId=&type= — stock adjustments, newest first. */
  @Get('adjustments')
  adjustments(@Query() query: ListAdjustmentsQuery) {
    return this.inventory.adjustments(query);
  }

  /** POST /api/inventory/adjustments — New stock adjustment (damaged, expired, count correction, other). */
  @Post('adjustments')
  createAdjustment(@Body() dto: CreateAdjustmentDto, @CurrentUser() user: AuthUser) {
    return this.inventory.createAdjustment(dto, user);
  }
}