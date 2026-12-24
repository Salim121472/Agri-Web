import { Module } from '@nestjs/common';

import { BatchesModule } from '../batches/batches.module';
import { ProductsModule } from '../products/products.module';
import { SalesModule } from '../sales/sales.module';
import { FulfillmentService } from './fulfillment.service';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';
import { PublicOrdersController } from './public-orders.controller';

/**
 * Module 22 — Cart & Online Orders, and Module 23 — Order Fulfillment & Delivery.
 * Uses ProductsService (Module 5) for the public products, BatchesService (Module 6) for stock and
 * SalesService (Module 11) for the sale of a delivered order.
 */
@Module({
  imports: [ProductsModule, BatchesModule, SalesModule],
  controllers: [OrdersController, PublicOrdersController],
  providers: [OrdersService, FulfillmentService],
})
export class OrdersModule {}