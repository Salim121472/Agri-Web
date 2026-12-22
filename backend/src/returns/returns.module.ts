import { Module } from '@nestjs/common';

import { PaymentsModule } from '../payments/payments.module';
import { ReturnsController } from './returns.controller';
import { ReturnsService } from './returns.service';

/**
 * Module 14 — Returns & Adjustments. Uses SupplierPaymentsService (Module 13) for what the shop
 * owes a supplier. ReturnsService is exported for the dashboard (16) and reports (17).
 */
@Module({
  imports: [PaymentsModule],
  controllers: [ReturnsController],
  providers: [ReturnsService],
  exports: [ReturnsService],
})
export class ReturnsModule {}