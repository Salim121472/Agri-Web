import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';

import { Public } from '../common/decorators';
import { ListPublicProductsQuery } from './dto/products.dto';
import { ProductsService } from './products.service';

/**
 * Module 5 — products for the public website (catalog, product pages, featured products).
 * No sign-in needed. Only active, published and label-verified products in an active
 * category are returned, without cost price or other internal fields.
 */
@Controller('public/products')
export class PublicProductsController {
  constructor(private readonly products: ProductsService) {}

  /** GET /api/public/products?categoryId=&brandId=&manufacturerId=&featured= */
  @Public()
  @Get()
  list(@Query() query: ListPublicProductsQuery) {
    return this.products.listPublic(query);
  }

  /** GET /api/public/products/:id — product detail page. */
  @Public()
  @Get(':id')
  details(@Param('id', ParseUUIDPipe) id: string) {
    return this.products.publicDetails(id);
  }
}