import { Injectable, NotFoundException } from '@nestjs/common';

import { BatchesService, EXPIRY_WARNING_DAYS } from '../batches/batches.service';
import type { AuthUser } from '../common/auth-user';
import { CreditLedgerService } from '../credit-ledger/credit-ledger.service';
import type { SecurityEventType } from '../generated/prisma/enums';
import { InventoryService } from '../inventory/inventory.service';
import { formatMoney, localIsoDate, localTime, todayIso } from '../payments/payments.dates';
import { SupplierPaymentsService } from '../payments/supplier-payments.service';
import { PrismaService } from '../prisma/prisma.service';
import { hasPermission } from '../users/permissions';
import type {
  ListNotificationsQuery,
  NotificationAreaLabel,
  NotificationTypeLabel,
  UpdatePreferencesDto,
} from './dto/notifications.dto';

/** Used until the user saves their own preferences. Same window as the Expiry page and the dashboard. */
const DEFAULT_PREFERENCES = {
  emailEnabled: true,
  inAppEnabled: true,
  dailySummary: true,
  lowStockAlerts: true,
  expiryAlerts: true,
  creditReminders: true,
  supplierReminders: true,
  orderAlerts: true,
  expiryDays: EXPIRY_WARNING_DAYS,
};
type Preferences = typeof DEFAULT_PREFERENCES;

/** An expiry alert that was read becomes unread again when this many days are left. */
const EXPIRY_REMINDERS = [7, 15, 30];

/** Security alerts stay in the inbox this long. */
const SECURITY_DAYS = 30;
const SECURITY_LIMIT = 50;

/** The newest waiting online orders in the inbox. The Orders page shows all of them. */
const ORDER_LIMIT = 50;

/** The security events worth an alert. The full list stays in GET /api/security-events. */
const SECURITY_MESSAGES: Partial<Record<SecurityEventType, string>> = {
  ACCOUNT_LOCKED: 'was locked after too many failed sign-ins',
  REFRESH_TOKEN_REUSED: 'had all sessions ended because an old sign-in token was used again (possible stolen session)',
  MFA_DISABLED: 'had MFA turned off',
  MFA_RECOVERY_CODE_USED: 'was opened with an MFA recovery code',
  PASSWORD_RESET: 'had its password reset by email link',
};

type Alert = {
  /** The same problem always has the same id, so it stays read until something changes. */
  id: string;
  type: NotificationTypeLabel;
  area: NotificationAreaLabel;
  message: string;
  /** Shop's local time, "2026-12-23T08:00:00". */
  createdAt: string;
  targetUrl?: string;
  /** Marked read before this moment = unread again (the problem was solved and came back). */
  since?: Date;
};

/**
 * Module 18 — Notifications & Alerts.
 *
 * - Alerts are built from the real records each time the inbox opens: low stock (7), expiry (6),
 *   customer credit (12), supplier payables (13) and security events (1). They are not stored,
 *   so an alert disappears by itself once the problem is solved.
 * - Only what belongs to a user is stored: which alerts they read, and their preferences.
 *   One person marking an alert read does not hide it from the others.
 * - Each role gets only the alerts it may see: stock for everyone, expiry with "inventory.view",
 *   customer credit with "credit.view", supplier payables with "payments.view", online orders
 *   with "orders.view".
 *   The Owner gets security alerts of every account, the others only of their own.
 * - Every alert type can be switched off, except security alerts.
 * - Every online order that waits for the shop is an alert until it is confirmed or cancelled (22).
 * - Emails and the daily summary are sent once an email provider is connected; until then the
 *   choice is only saved.
 */
@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventory: InventoryService,
    private readonly batches: BatchesService,
    private readonly creditLedger: CreditLedgerService,
    private readonly supplierPayments: SupplierPaymentsService,
  ) {}

  // ─── Inbox ───────────────────────────────────────────────────────────────

  /** Current alerts, newest first, with the number of unread ones (before the filters). */
  async list(query: ListNotificationsQuery, user: AuthUser) {
    const { items, inAppEnabled } = await this.inbox(user);
    return {
      unreadCount: items.filter((item) => !item.readAt).length,
      inAppEnabled,
      items: items.filter(
        (item) =>
          (!query.type || item.type === query.type) &&
          (!query.status || (query.status === 'Read') === Boolean(item.readAt)),
      ),
    };
  }

  /** For the bell in the header. */
  async unreadCount(user: AuthUser) {
    const { items } = await this.inbox(user);
    return { unreadCount: items.filter((item) => !item.readAt).length };
  }

  async markRead(id: string, user: AuthUser) {
    const { items } = await this.inbox(user);
    const item = items.find((alert) => alert.id === id);
    if (!item) throw new NotFoundException('This alert no longer exists.');

    if (!item.readAt) await this.saveRead([id], items, user);
    return this.list({}, user);
  }

  async markAllRead(user: AuthUser) {
    const { items } = await this.inbox(user);
    await this.saveRead(items.filter((item) => !item.readAt).map((item) => item.id), items, user);
    return this.list({}, user);
  }

  // ─── Preferences (each user has their own) ───────────────────────────────

  async preferences(user: AuthUser): Promise<Preferences> {
    const saved = await this.prisma.notificationPreference.findUnique({
      where: { userId: user.id },
      omit: { userId: true, updatedAt: true },
    });
    return saved ?? DEFAULT_PREFERENCES;
  }

  async updatePreferences(dto: UpdatePreferencesDto, user: AuthUser) {
    await this.prisma.notificationPreference.upsert({
      where: { userId: user.id },
      create: { ...DEFAULT_PREFERENCES, ...dto, userId: user.id },
      update: { ...dto },
    });
    return this.preferences(user);
  }

  // ─── Alerts ──────────────────────────────────────────────────────────────

  /** The alerts this user may see and has not switched off, with their read time. */
  private async inbox(user: AuthUser) {
    const preferences = await this.preferences(user);
    const on = (wanted: boolean) => preferences.inAppEnabled && wanted;

    const [stock, expiry, credit, suppliers, orders, security, reads] = await Promise.all([
      on(preferences.lowStockAlerts) ? this.stockAlerts(user) : [],
      on(preferences.expiryAlerts) ? this.expiryAlerts(preferences.expiryDays, user) : [],
      on(preferences.creditReminders) ? this.creditAlerts(user) : [],
      on(preferences.supplierReminders) ? this.supplierAlerts(user) : [],
      on(preferences.orderAlerts) ? this.orderAlerts(user) : [],
      this.securityAlerts(user),
      this.prisma.notificationRead.findMany({ where: { userId: user.id } }),
    ]);
    const readTimes = new Map(reads.map((read) => [read.alertId, read.readAt]));

    const items = [...security, ...orders, ...stock, ...expiry, ...credit, ...suppliers]
      .map(({ since, ...alert }) => {
        const readAt = readTimes.get(alert.id);
        const isRead = readAt !== undefined && (!since || readAt >= since);
        return { ...alert, readAt: isRead ? readAt.toISOString() : null };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return { items, inAppEnabled: preferences.inAppEnabled };
  }

  /** Active products at or below their low-stock level, out of stock first. */
  private async stockAlerts(user: AuthUser): Promise<Alert[]> {
    if (!hasPermission(user.role, 'products.view')) return [];

    const { products } = await this.inventory.lowStock();
    // When new stock last came in: running low again after that is a new problem.
    const restocked = await this.prisma.inventoryTransaction.groupBy({
      by: ['productId'],
      where: { productId: { in: products.map((product) => product.productId) }, type: { in: ['PURCHASE', 'OPENING_STOCK'] } },
      _max: { createdAt: true },
    });
    const since = new Map(restocked.map((row) => [row.productId, row._max.createdAt ?? undefined]));

    return products
      .map((product): Alert => {
        const name = `${product.productName} ${product.productPack}`;
        return {
          id: `stock-${product.productId}-${product.state === 'Out of stock' ? 'out' : 'low'}`,
          type: 'Stock',
          area: 'Inventory',
          message:
            product.state === 'Out of stock'
              ? `${name} is out of stock`
              : `${name} is low: ${product.sellable} left (alert at ${product.lowStockLevel})`,
          createdAt: this.thisMorning(),
          // Only pages this role can open.
          targetUrl: hasPermission(user.role, 'inventory.view') ? '/dashboard/inventory' : '/dashboard/products',
          since: since.get(product.productId),
        };
      })
      .sort((a, b) => Number(b.id.endsWith('-out')) - Number(a.id.endsWith('-out')));
  }

  /** Batches in stock that are expired, or expire within the user's alert window. */
  private async expiryAlerts(days: number, user: AuthUser): Promise<Alert[]> {
    if (!hasPermission(user.role, 'inventory.view')) return [];

    const { batches } = await this.batches.expiryAlerts({ days }, user);
    return batches.map((batch) => {
      const name = `${batch.productName} ${batch.productPack} batch ${batch.batchNumber}`;
      const left = batch.daysToExpiry;
      const reminder = EXPIRY_REMINDERS.find((limit) => left <= limit);

      return {
        id: left < 0 ? `expired-${batch.id}` : `expiry-${batch.id}${reminder ? `-${reminder}` : ''}`,
        type: 'Expiry',
        area: 'Inventory',
        message:
          left < 0
            ? `${name} has expired (${batch.balance} units blocked from sale)`
            : `${name} expires ${left === 0 ? 'today' : left === 1 ? 'tomorrow' : `in ${left} days`} (${batch.balance} units)`,
        createdAt: this.thisMorning(),
        targetUrl: '/dashboard/inventory?view=batches',
      };
    });
  }

  /** Customers over their credit limit, and customers with an overdue payment (Module 12). */
  private async creditAlerts(user: AuthUser): Promise<Alert[]> {
    if (!hasPermission(user.role, 'credit.view')) return [];

    const customers = await this.prisma.customer.findMany({
      select: { id: true, name: true, creditLimit: true },
      orderBy: { name: 'asc' },
    });
    const summaries = await this.creditLedger.balances(customers.map((customer) => customer.id));

    return customers.flatMap((customer): Alert[] => {
      const { balance = 0, overdue = false, nextDueDate = null } = summaries.get(customer.id) ?? {};
      const limit = Number(customer.creditLimit);
      const shared = {
        type: 'Credit' as const,
        area: 'Finance' as const,
        targetUrl: `/dashboard/credit-ledger?customer=${customer.id}`,
      };

      return [
        ...(balance > 0 && balance > limit
          ? [
              {
                ...shared,
                // The balance is part of the id: owing a different amount is a new alert.
                id: `limit-${customer.id}-${balance}`,
                message: `${customer.name} is over the credit limit (Rs. ${formatMoney(balance)} of Rs. ${formatMoney(limit)})`,
                createdAt: this.thisMorning(),
              },
            ]
          : []),
        ...(overdue && nextDueDate
          ? [
              {
                ...shared,
                id: `overdue-${customer.id}-${nextDueDate}`,
                message: `${customer.name} payment overdue since ${nextDueDate} (Rs. ${formatMoney(balance)})`,
                createdAt: `${nextDueDate}T09:00:00`,
              },
            ]
          : []),
      ];
    });
  }

  /** What the shop owes each supplier (Module 13), highest first. */
  private async supplierAlerts(user: AuthUser): Promise<Alert[]> {
    if (!hasPermission(user.role, 'payments.view')) return [];

    const { suppliers } = await this.supplierPayments.payables();
    return suppliers
      .filter((supplier) => supplier.payable > 0)
      .map((supplier) => ({
        id: `payable-${supplier.supplierId}-${supplier.payable}`,
        type: 'Supplier',
        area: 'Finance',
        message: `Rs. ${formatMoney(supplier.payable)} payable to ${supplier.name}`,
        createdAt: this.thisMorning(),
        targetUrl: '/dashboard/payments?view=suppliers',
      }));
  }

  /** New online orders that the shop has not confirmed yet (Module 22). */
  private async orderAlerts(user: AuthUser): Promise<Alert[]> {
    if (!hasPermission(user.role, 'orders.view')) return [];

    const orders = await this.prisma.onlineOrder.findMany({
      where: { status: 'PENDING' },
      select: { id: true, orderNumber: true, customerName: true, fulfillment: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
      take: ORDER_LIMIT,
    });
    return orders.map((order) => ({
      id: `order-${order.id}`,
      type: 'Order',
      area: 'Storefront',
      message: `New online order ${order.orderNumber} from ${order.customerName} (${order.fulfillment === 'PICKUP' ? 'pickup' : 'delivery'})`,
      createdAt: `${localIsoDate(order.createdAt)}T${localTime(order.createdAt)}:00`,
      targetUrl: `/dashboard/orders?id=${order.id}`,
    }));
  }

  /** Important account events of the last 30 days: every account for the Owner, their own for the others. */
  private async securityAlerts(user: AuthUser): Promise<Alert[]> {
    const seesAll = hasPermission(user.role, 'users.manage');
    const start = new Date();
    start.setDate(start.getDate() - SECURITY_DAYS);

    const events = await this.prisma.securityEvent.findMany({
      where: {
        type: { in: Object.keys(SECURITY_MESSAGES) as SecurityEventType[] },
        createdAt: { gte: start },
        ...(seesAll ? {} : { userId: user.id }),
      },
      select: { id: true, type: true, userId: true, email: true, createdAt: true, user: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
      take: SECURITY_LIMIT,
    });

    return events.map((event) => {
      const account = event.userId === user.id ? 'Your account' : `The account of ${event.user?.name ?? event.email ?? 'an unknown user'}`;
      return {
        id: `security-${event.id}`,
        type: 'Security',
        area: 'Security',
        message: `${account} ${SECURITY_MESSAGES[event.type]}`,
        createdAt: `${localIsoDate(event.createdAt)}T${localTime(event.createdAt)}:00`,
        ...(seesAll && event.userId ? { targetUrl: `/dashboard/users?view=details&id=${event.userId}` } : {}),
      };
    });
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────

  /** Saves the alerts as read, and forgets old ones that are gone, so the table never grows for nothing. */
  private async saveRead(ids: string[], current: { id: string }[], user: AuthUser) {
    const readAt = new Date();
    await this.prisma.$transaction([
      this.prisma.notificationRead.deleteMany({
        where: { userId: user.id, OR: [{ alertId: { in: ids } }, { alertId: { notIn: current.map((item) => item.id) } }] },
      }),
      this.prisma.notificationRead.createMany({
        data: ids.map((alertId) => ({ userId: user.id, alertId, readAt })),
        skipDuplicates: true,
      }),
    ]);
  }

  /** Alerts about the situation now are dated this morning, as on the Notifications page. */
  private thisMorning() {
    return `${todayIso()}T08:00:00`;
  }
}