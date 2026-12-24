import { Controller, Get, Query } from '@nestjs/common';

import { Public } from '../common/decorators';
import { PublicSearchQuery } from './dto/search.dto';
import { SearchService } from './search.service';

/**
 * Module 21 — Search for website visitors. No sign-in needed, read only.
 * Only products customers may see are searched (the same ones as GET /api/public/products).
 */
@Controller('public/search')
export class PublicSearchController {
  constructor(private readonly searchService: SearchService) {}

  /** GET /api/public/search?q=&category=&brand=&manufacturer=&crop=&problem=&activeIngredient=&pack=&availability=&page=&limit= */
  @Public()
  @Get()
  search(@Query() query: PublicSearchQuery) {
    return this.searchService.searchPublic(query);
  }

  /** GET /api/public/search/filters — the choices for each filter list of the shop page. */
  @Public()
  @Get('filters')
  filters() {
    return this.searchService.publicFilters();
  }
}