import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';

import { RequirePermissions } from '../common/decorators';
import { CategoriesService } from './categories.service';
import { CreateCategoryDto, UpdateCategoryDto, UpdateCategoryStatusDto } from './dto/categories.dto';

/**
 * Module 3 — Product Categories (staff). All routes start with /api/categories.
 * Reading needs "products.view" (every role); changes need "products.manage"
 * (Owner, Manager, Inventory Staff).
 */
@Controller('categories')
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  /** GET /api/categories — every category, each parent followed by its subcategories. */
  @RequirePermissions('products.view')
  @Get()
  list() {
    return this.categories.list();
  }

  /** GET /api/categories/:id — one category (Edit Category page). */
  @RequirePermissions('products.view')
  @Get(':id')
  details(@Param('id', ParseUUIDPipe) id: string) {
    return this.categories.details(id);
  }

  /** POST /api/categories — Add Category or subcategory. */
  @RequirePermissions('products.manage')
  @Post()
  create(@Body() dto: CreateCategoryDto) {
    return this.categories.create(dto);
  }

  /** PATCH /api/categories/:id — Edit Category (name, group, parent, slug, sort order, image, status). */
  @RequirePermissions('products.manage')
  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCategoryDto) {
    return this.categories.update(id, dto);
  }

  /** PATCH /api/categories/:id/status — Activate / Deactivate. */
  @RequirePermissions('products.manage')
  @Patch(':id/status')
  setStatus(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCategoryStatusDto) {
    return this.categories.setStatus(id, dto);
  }
}