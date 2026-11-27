import { Controller, Get } from '@nestjs/common';

import { Public } from '../common/decorators';
import { BrandsService } from './brands.service';

/**
 * Module 4 — brands and manufacturers for the public website
 * ("Trusted brands" and the shop filters). No sign-in needed; active records only.
 */
@Controller('public')
export class PublicBrandsController {
  constructor(private readonly brands: BrandsService) {}

  /** GET /api/public/brands */
  @Public()
  @Get('brands')
  brandsList() {
    return this.brands.listPublicBrands();
  }

  /** GET /api/public/manufacturers */
  @Public()
  @Get('manufacturers')
  manufacturersList() {
    return this.brands.listPublicManufacturers();
  }
}