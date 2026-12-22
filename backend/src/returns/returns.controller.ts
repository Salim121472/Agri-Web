import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';

import type { AuthUser } from '../common/auth-user';
import { CurrentUser, RequirePermissions } from '../common/decorators';
import { CreateReturnDto, ListReturnsQuery, RejectReturnDto, ReturnSourceQuery } from './dto/returns.dto';
import { ReturnsService } from './returns.service';

/**
 * Module 14 — Returns & Adjustments. All routes start with /api/returns.
 * Every route needs "returns.view" (Owner, Manager, Cashier), the same permission the frontend
 * uses for the Returns page. Approving and rejecting also need "returns.approve" (Owner, Manager).
 * Supplier returns show purchase costs, so they also need "purchases.view" (checked in the service).
 * There is no edit or delete: a wrong request is rejected and entered again.
 */
@RequirePermissions('returns.view')
@Controller('returns')
export class ReturnsController {
  constructor(private readonly returns: ReturnsService) {}

  /** GET /api/returns?search=&type=&status=&from=&to=&limit= — returns, newest first. */
  @Get()
  list(@Query() query: ListReturnsQuery, @CurrentUser() user: AuthUser) {
    return this.returns.list(query, user);
  }

  /** GET /api/returns/source?type=&sourceId= — lines of one sale / purchase and how many units can still be returned. */
  @Get('source')
  source(@Query() query: ReturnSourceQuery, @CurrentUser() user: AuthUser) {
    return this.returns.source(query, user);
  }

  /** GET /api/returns/:id */
  @Get(':id')
  details(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.returns.details(id, user);
  }

  /** POST /api/returns — request a return. Saved as Pending: stock and money do not change yet. */
  @Post()
  create(@Body() dto: CreateReturnDto, @CurrentUser() user: AuthUser) {
    return this.returns.create(dto, user);
  }

  /** POST /api/returns/:id/approve — creates the linked stock and money entries. */
  @RequirePermissions('returns.view', 'returns.approve')
  @Post(':id/approve')
  approve(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.returns.approve(id, user);
  }

  /** POST /api/returns/:id/reject — refuses a pending return with a reason. Nothing changes in stock or money. */
  @RequirePermissions('returns.view', 'returns.approve')
  @Post(':id/reject')
  reject(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RejectReturnDto, @CurrentUser() user: AuthUser) {
    return this.returns.reject(id, dto, user);
  }
}