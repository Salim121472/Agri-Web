import { Controller, Get, Query } from '@nestjs/common';

import type { AuthUser } from '../common/auth-user';
import { CurrentUser, RequirePermissions } from '../common/decorators';
import { ScanQuery, StaffSearchQuery } from './dto/search.dto';
import { SearchService } from './search.service';

/**
 * Module 21 — Search for staff. All routes start with /api/search and are read only.
 * Every route needs "products.view" (every role), the same permission as GET /api/products.
 */
@RequirePermissions('products.view')
@Controller('search')
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  /** GET /api/search?q=&category=&brand=&manufacturer=&crop=&problem=&activeIngredient=&pack=&availability=&isActive=&page=&limit= */
  @Get()
  search(@Query() query: StaffSearchQuery, @CurrentUser() user: AuthUser) {
    return this.searchService.searchStaff(query, user);
  }

  /** GET /api/search/filters — the choices for each filter list. */
  @Get('filters')
  filters(@CurrentUser() user: AuthUser) {
    return this.searchService.staffFilters(user);
  }

  /** GET /api/search/scan?code= — the active product with exactly this barcode or SKU. */
  @Get('scan')
  scan(@Query() query: ScanQuery, @CurrentUser() user: AuthUser) {
    return this.searchService.scan(query.code, user);
  }
}