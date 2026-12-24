import { Controller, Get, Query } from '@nestjs/common';

import { Public } from '../common/decorators';
import { PublicStockQuery } from './dto/storefront.dto';
import { StorefrontService } from './storefront.service';

/**
 * Module 20 — Public Website. Routes: /api/public/storefront/... No sign-in needed, read only.
 * The catalog itself: /api/public/products, /public/categories, /public/brands, /public/manufacturers.
 */
@Controller('public/storefront')
export class StorefrontController {
  constructor(private readonly storefront: StorefrontService) {}

  /** GET /api/public/storefront/sections — featured, popular and new products of the homepage. */
  @Public()
  @Get('sections')
  sections() {
    return this.storefront.sections();
  }

  /** GET /api/public/storefront/stock?productId= — in stock or not, for every public product or one. */
  @Public()
  @Get('stock')
  stock(@Query() query: PublicStockQuery) {
    return this.storefront.stock(query);
  }
}