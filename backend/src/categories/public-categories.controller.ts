import { Controller, Get } from '@nestjs/common';

import { Public } from '../common/decorators';
import { CategoriesService } from './categories.service';

/**
 * Module 3 — categories for the public website (Module 20 uses them for navigation).
 * No sign-in needed. Kept apart from CategoriesController, whose routes are for staff.
 */
@Controller('public/categories')
export class PublicCategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  /** GET /api/public/categories — active categories in storefront order. */
  @Public()
  @Get()
  list() {
    return this.categories.listPublic();
  }
}