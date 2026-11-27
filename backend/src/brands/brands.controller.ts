import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';

import { RequirePermissions } from '../common/decorators';
import { BrandsService } from './brands.service';
import { CreateBrandDto, ListBrandsQuery, UpdateBrandDto, UpdateRecordStatusDto } from './dto/brands.dto';

/**
 * Module 4 — Brands (staff). All routes start with /api/brands.
 * Reading needs "products.view" (every role); changes need "products.manage"
 * (Owner, Manager, Inventory Staff).
 */
@Controller('brands')
export class BrandsController {
  constructor(private readonly brands: BrandsService) {}

  /** GET /api/brands?manufacturerId=&status= — every brand with its manufacturer's name. */
  @RequirePermissions('products.view')
  @Get()
  list(@Query() query: ListBrandsQuery) {
    return this.brands.listBrands(query);
  }

  /** GET /api/brands/:id — one brand. */
  @RequirePermissions('products.view')
  @Get(':id')
  details(@Param('id', ParseUUIDPipe) id: string) {
    return this.brands.brandDetails(id);
  }

  /** POST /api/brands — Add Brand. */
  @RequirePermissions('products.manage')
  @Post()
  create(@Body() dto: CreateBrandDto) {
    return this.brands.createBrand(dto);
  }

  /** PATCH /api/brands/:id — Edit Brand (name, manufacturer, status). */
  @RequirePermissions('products.manage')
  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateBrandDto) {
    return this.brands.updateBrand(id, dto);
  }

  /** PATCH /api/brands/:id/status — Activate / Deactivate. */
  @RequirePermissions('products.manage')
  @Patch(':id/status')
  setStatus(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateRecordStatusDto) {
    return this.brands.setBrandStatus(id, dto);
  }
}