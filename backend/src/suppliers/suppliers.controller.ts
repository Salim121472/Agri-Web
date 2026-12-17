import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';

import { RequirePermissions } from '../common/decorators';
import { CreateSupplierDto, ListSuppliersQuery, UpdateSupplierDto, UpdateSupplierStatusDto } from './dto/suppliers.dto';
import { SuppliersService } from './suppliers.service';

/**
 * Module 8 — Suppliers (staff). All routes start with /api/suppliers.
 * Every route needs "suppliers.view" (Owner, Manager, Inventory Staff, Accountant),
 * the same permission the frontend uses for the Suppliers pages.
 * There is no delete: suppliers keep their history, so they are deactivated instead.
 */
@RequirePermissions('suppliers.view')
@Controller('suppliers')
export class SuppliersController {
  constructor(private readonly suppliers: SuppliersService) {}

  /** GET /api/suppliers?search=&status= — supplier list with summary. */
  @Get()
  list(@Query() query: ListSuppliersQuery) {
    return this.suppliers.list(query);
  }

  /** GET /api/suppliers/:id — one supplier with summary and purchase history. */
  @Get(':id')
  details(@Param('id', ParseUUIDPipe) id: string) {
    return this.suppliers.details(id);
  }

  /** POST /api/suppliers — Add Supplier. */
  @Post()
  create(@Body() dto: CreateSupplierDto) {
    return this.suppliers.create(dto);
  }

  /** PATCH /api/suppliers/:id — Edit Supplier (send only the fields that change). */
  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateSupplierDto) {
    return this.suppliers.update(id, dto);
  }

  /** PATCH /api/suppliers/:id/status — Activate / Deactivate. */
  @Patch(':id/status')
  setStatus(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateSupplierStatusDto) {
    return this.suppliers.setStatus(id, dto);
  }
}