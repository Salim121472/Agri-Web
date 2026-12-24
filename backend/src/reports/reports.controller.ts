import { Controller, Get, Param, Query, StreamableFile } from '@nestjs/common';

import type { AuthUser } from '../common/auth-user';
import { CurrentUser, RequirePermissions } from '../common/decorators';
import { ExportReportQuery, ReportQuery, ReportTypeParam, SalesTrendQuery } from './dto/reports.dto';
import { reportToExcel, reportToPdf } from './report-export';
import { ReportsService } from './reports.service';

const EXCEL_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/**
 * Module 17 — Reports & Exports. All routes start with /api/reports.
 * Every route needs "reports.view" (Owner, Manager, Accountant). Money reports also need
 * "reports.financial" and stock at cost needs "products.cost" (checked in ReportsService).
 */
@RequirePermissions('reports.view')
@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  /** GET /api/reports — the reports this role may open. */
  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.reports.list(user);
  }

  /** GET /api/reports/sales-trend?days= — net sales per day, for the chart on the Reports page. */
  @Get('sales-trend')
  salesTrend(@Query() query: SalesTrendQuery, @CurrentUser() user: AuthUser) {
    return this.reports.salesTrend(query, user);
  }

  /** GET /api/reports/:type?from=&to=&category=&search=&productId=&customerId=&supplierId= */
  @Get(':type')
  report(@Param() { type }: ReportTypeParam, @Query() query: ReportQuery, @CurrentUser() user: AuthUser) {
    return this.reports.report(type, query, user);
  }

  /** GET /api/reports/:type/export?format=xlsx|pdf&… — the same report as an Excel or PDF file. */
  @Get(':type/export')
  async export(@Param() { type }: ReportTypeParam, @Query() query: ExportReportQuery, @CurrentUser() user: AuthUser) {
    const { format, ...filters } = query;
    const [report, shopName] = await Promise.all([this.reports.report(type, filters, user), this.reports.shopName()]);
    const file = format === 'xlsx' ? await reportToExcel(report, shopName, filters) : await reportToPdf(report, shopName, filters);

    // e.g. sales-report-from-2026-12-01-to-2026-12-31.xlsx
    const period = `${report.from ? `-from-${report.from}` : ''}${report.to ? `-to-${report.to}` : ''}`;
    return new StreamableFile(file, {
      type: format === 'xlsx' ? EXCEL_TYPE : 'application/pdf',
      disposition: `attachment; filename="${type}-report${period}.${format}"`,
      length: file.length,
    });
  }
}