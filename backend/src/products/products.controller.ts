import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';

import type { AuthUser } from '../common/auth-user';
import { CurrentUser, RequirePermissions } from '../common/decorators';
import { CreateProductDto, ListProductsQuery, UpdateProductDto, UpdateProductStatusDto } from './dto/products.dto';
import { ProductsService } from './products.service';

/**
 * Module 5 — Products (staff). All routes start with /api/products.
 * Reading needs "products.view" (every role); changes need "products.manage"
 * (Owner, Manager, Inventory Staff). Purchase cost is only sent to and accepted
 * from roles with "products.cost" (Owner, Manager, Accountant).
 * There is no delete: products keep their history, so they are deactivated instead.
 */
@Controller('products')
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  /** GET /api/products?search=&categoryId=&brandId=&manufacturerId=&isActive= */
  @RequirePermissions('products.view')
  @Get()
  list(@Query() query: ListProductsQuery, @CurrentUser() user: AuthUser) {
    return this.products.list(query, user);
  }

  /** GET /api/products/:id — one product. */
  @RequirePermissions('products.view')
  @Get(':id')
  details(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.products.details(id, user);
  }

  /** POST /api/products — Add Product. */
  @RequirePermissions('products.manage')
  @Post()
  create(@Body() dto: CreateProductDto, @CurrentUser() user: AuthUser) {
    return this.products.create(dto, user);
  }

  /** PATCH /api/products/:id — Edit Product (send only the fields that change). */
  @RequirePermissions('products.manage')
  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateProductDto, @CurrentUser() user: AuthUser) {
    return this.products.update(id, dto, user);
  }

  /** PATCH /api/products/:id/status — Activate / Deactivate. */
  @RequirePermissions('products.manage')
  @Patch(':id/status')
  setStatus(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateProductStatusDto, @CurrentUser() user: AuthUser) {
    return this.products.setStatus(id, dto, user);
  }
}