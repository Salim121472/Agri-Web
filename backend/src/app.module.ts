import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';

import { AppController } from './app.controller';
import { AuditLogsModule } from './audit-logs/audit-logs.module';
import { AuthModule } from './auth/auth.module';
import { BatchesModule } from './batches/batches.module';
import { BrandsModule } from './brands/brands.module';
import { CategoriesModule } from './categories/categories.module';
import { CreditLedgerModule } from './credit-ledger/credit-ledger.module';
import { CustomersModule } from './customers/customers.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { AccessTokenGuard } from './common/guards/access-token.guard';
import { PermissionsGuard } from './common/guards/permissions.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { validateEnv } from './config/env.validation';
import { ExpensesModule } from './expenses/expenses.module';
import { FilesModule } from './files/files.module';
import { InventoryModule } from './inventory/inventory.module';
import { MailModule } from './mail/mail.module';
import { NotificationsModule } from './notifications/notifications.module';
import { OrdersModule } from './orders/orders.module';
import { PaymentsModule } from './payments/payments.module';
import { PrismaModule } from './prisma/prisma.module';
import { ProductsModule } from './products/products.module';
import { PurchasesModule } from './purchases/purchases.module';
import { ReportsModule } from './reports/reports.module';
import { ReturnsModule } from './returns/returns.module';
import { SalesModule } from './sales/sales.module';
import { SearchModule } from './search/search.module';
import { SecurityEventsModule } from './security-events/security-events.module';
import { SettingsModule } from './settings/settings.module';
import { StorefrontModule } from './storefront/storefront.module';
import { SuppliersModule } from './suppliers/suppliers.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),

    // Default rate limit for every route: 120 requests per minute per IP.
    // Sign-in, password and MFA routes use stricter limits (see auth.constants.ts).
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 120 }]),

    JwtModule.registerAsync({
      global: true,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_ACCESS_SECRET'),
        signOptions: { issuer: 'agribusiness-api' },
        verifyOptions: { issuer: 'agribusiness-api' },
      }),
    }),

    PrismaModule,
    MailModule,
    SecurityEventsModule,

    // File uploads (Modules 5, 9 and 15)
    FilesModule,

    // Module 1
    AuthModule,

    // Module 2
    UsersModule,

    // Module 3
    CategoriesModule,

    // Module 4
    BrandsModule,

    // Module 5
    ProductsModule,

    // Module 6
    BatchesModule,

    // Module 7
    InventoryModule,

    // Module 8
    SuppliersModule,

    // Module 9
    PurchasesModule,

    // Module 10
    CustomersModule,

    // Module 11
    SalesModule,

    // Module 12
    CreditLedgerModule,

    // Module 13
    PaymentsModule,

    // Module 14
    ReturnsModule,

    // Module 15
    ExpensesModule,

    // Module 16
    DashboardModule,

    // Module 17
    ReportsModule,

    // Module 18
    NotificationsModule,

    // Module 19
    AuditLogsModule,

    // Module 20
    StorefrontModule,

    // Module 21
    SearchModule,

    // Module 22
    OrdersModule,

    // Module 24
    SettingsModule,
  ],
  controllers: [AppController],
  providers: [
    // Global guards run in this order on every request:
    { provide: APP_GUARD, useClass: ThrottlerGuard }, // 1. rate limit
    { provide: APP_GUARD, useClass: AccessTokenGuard }, // 2. signed in? (skipped for @Public routes)
    { provide: APP_GUARD, useClass: RolesGuard }, // 3. allowed role? (only for @Roles routes)
    { provide: APP_GUARD, useClass: PermissionsGuard }, // 4. allowed action? (only for @RequirePermissions routes)
  ],
})
export class AppModule {}