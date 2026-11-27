import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';

import { RequirePermissions } from '../common/decorators';
import { BrandsService } from './brands.service';
import {
  CreateManufacturerDto,
  ListManufacturersQuery,
  UpdateManufacturerDto,
  UpdateRecordStatusDto,
} from './dto/brands.dto';

/**
 * Module 4 — Manufacturers (staff). All routes start with /api/manufacturers.
 * Reading needs "products.view" (every role); changes need "products.manage"
 * (Owner, Manager, Inventory Staff).
 */
@Controller('manufacturers')
export class ManufacturersController {
  constructor(private readonly brands: BrandsService) {}

  /** GET /api/manufacturers?status= — every manufacturer with its number of brands. */
  @RequirePermissions('products.view')
  @Get()
  list(@Query() query: ListManufacturersQuery) {
    return this.brands.listManufacturers(query);
  }

  /** GET /api/manufacturers/:id — profile, contact details and the brands it owns. */
  @RequirePermissions('products.view')
  @Get(':id')
  details(@Param('id', ParseUUIDPipe) id: string) {
    return this.brands.manufacturerDetails(id);
  }

  /** POST /api/manufacturers — Add Manufacturer. */
  @RequirePermissions('products.manage')
  @Post()
  create(@Body() dto: CreateManufacturerDto) {
    return this.brands.createManufacturer(dto);
  }

  /** PATCH /api/manufacturers/:id — Edit Manufacturer (name, country, phone, email, status). */
  @RequirePermissions('products.manage')
  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateManufacturerDto) {
    return this.brands.updateManufacturer(id, dto);
  }

  /** PATCH /api/manufacturers/:id/status — Activate / Deactivate. */
  @RequirePermissions('products.manage')
  @Patch(':id/status')
  setStatus(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateRecordStatusDto) {
    return this.brands.setManufacturerStatus(id, dto);
  }
}