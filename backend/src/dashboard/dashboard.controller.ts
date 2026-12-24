import { Controller, Get } from '@nestjs/common';

import type { AuthUser } from '../common/auth-user';
import { CurrentUser } from '../common/decorators';
import { DashboardService } from './dashboard.service';

/**
 * Module 16 — Dashboard. Route: /api/dashboard.
 * Every signed-in role may open it, the same as the Dashboard page. The answer depends on the
 * role: sales, profit and balances need "reports.financial" (see DashboardService).
 */
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  /** GET /api/dashboard — today's figures, 7-day trend, stock alerts, recent sales and best sellers. */
  @Get()
  overview(@CurrentUser() user: AuthUser) {
    return this.dashboard.overview(user);
  }
}