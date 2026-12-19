import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';

import { RequirePermissions } from '../common/decorators';
import { CreateCustomerDto, ListCustomersQuery, UpdateCustomerDto, UpdateCustomerStatusDto } from './dto/customers.dto';
import { CustomersService } from './customers.service';

/**
 * Module 10 — Customers (staff). All routes start with /api/customers.
 * Every route needs "customers.view" (Owner, Manager, Cashier, Accountant),
 * the same permission the frontend uses for the Customers pages.
 * There is no delete: customers keep their history, so they are deactivated instead.
 */
@RequirePermissions('customers.view')
@Controller('customers')
export class CustomersController {
  constructor(private readonly customers: CustomersService) {}

  /** GET /api/customers?search=&status=&area= — customer list with summary. */
  @Get()
  list(@Query() query: ListCustomersQuery) {
    return this.customers.list(query);
  }

  /** GET /api/customers/areas — villages / areas already used, A–Z. */
  @Get('areas')
  areas() {
    return this.customers.areas();
  }

  /** GET /api/customers/:id — one customer with summary, purchase history and credit ledger. */
  @Get(':id')
  details(@Param('id', ParseUUIDPipe) id: string) {
    return this.customers.details(id);
  }

  /** POST /api/customers — Add Customer. */
  @Post()
  create(@Body() dto: CreateCustomerDto) {
    return this.customers.create(dto);
  }

  /** PATCH /api/customers/:id — Edit Customer (send only the fields that change). */
  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCustomerDto) {
    return this.customers.update(id, dto);
  }

  /** PATCH /api/customers/:id/status — Activate / Deactivate. */
  @Patch(':id/status')
  setStatus(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCustomerStatusDto) {
    return this.customers.setStatus(id, dto);
  }
}