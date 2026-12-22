import { useMemo, useSyncExternalStore } from "react";

import { getCustomerBalance, getNextDueDate } from "@/data/credit-ledger/creditLedger";
import { expenseStore } from "@/data/expenses/expenses";
import { getCashTransactions } from "@/data/payments/cashManagement";
import { getSaleTotal, getSaleCost } from "@/data/sales/sales";
import { getBatchRows, todayISO } from "@/data/inventory/ledger";
import { getStockState } from "@/data/products/products";
import { useLocalStore } from "@/hooks/useLocalStore";
import { formatCurrency } from "@/lib/format";
import { useProducts } from "@/hooks/useProducts";
import { useInventory } from "@/hooks/useInventory";
import { useSuppliers } from "@/hooks/useSuppliers";
import { useSupplierList } from "@/hooks/useSupplierList";
import { usePurchaseList } from "@/hooks/usePurchaseList";
import { useCustomerList } from "@/hooks/useCustomerList";
import { useSaleList } from "@/hooks/useSaleList";
import { useCreditEntries } from "@/hooks/useCreditEntries";
import { useSupplierPaymentList } from "@/hooks/useSupplierPaymentList";
import { useReturnList } from "@/hooks/useReturnList";
import { orderStore } from "@/data/orders/orders";
import { getLongestExpiryWindow } from "@/data/settings/businessSettings";
import { useBusinessSettings } from "@/hooks/useBusinessSettings";
import {
  notificationPreferenceStore,
  notificationReadStore,
  type NotificationRecord,
} from "@/data/notifications/notifications";

/** Customers with live totals from sales and the credit ledger. */
export function useCustomers() {
  // Customer records from the API (Module 10), then the browser-saved demo customers.
  const { customers, apiIds, apiDueDates } = useCustomerList();
  // Sales from the API (Module 11), then the browser-saved demo sales.
  const { sales } = useSaleList();
  // Credit ledger from the API (Module 12), then the browser ledger of demo customers.
  const entries = useCreditEntries();

  return useMemo(
    () =>
      customers.map((customer) => {
        const own = sales.filter((sale) => sale.customerId === customer.id && sale.status === "Completed");

        return {
          ...customer,
          totalPurchases: own.reduce((total, sale) => total + getSaleTotal(sale), 0),
          saleCount: own.length,
          lastPurchase: own.map((sale) => sale.date).sort().at(-1) ?? null,
          outstanding: getCustomerBalance(customer.id, entries),
          // Database customers: the due date the API calculated (unpaid credit sales only).
          nextDueDate: apiIds.has(customer.id) ? (apiDueDates.get(customer.id) ?? null) : getNextDueDate(customer.id, entries),
        };
      }),
    [customers, apiIds, apiDueDates, sales, entries]
  );
}

/** Every money record (in and out), built from the source documents. */
export function useCashTransactions() {
  // Sales from the API (Module 11), then the browser-saved demo sales.
  const { sales } = useSaleList();
  const creditEntries = useCreditEntries();
  const { customers } = useCustomerList();
  const { suppliers } = useSupplierList();
  // Supplier payments from the API (Module 13), then demo payments; reversed ones never moved money.
  const { activePayments: supplierPayments } = useSupplierPaymentList();
  const { purchases } = usePurchaseList();
  const expenses = useLocalStore(expenseStore);
  // Returns from the API (Module 14), then the browser-saved demo returns.
  const { returns } = useReturnList();

  return useMemo(
    () =>
      getCashTransactions({
        sales,
        creditEntries,
        customerNames: new Map(customers.map((item) => [item.id, item.name])),
        supplierPayments,
        supplierNames: new Map(suppliers.map((item) => [item.id, item.name])),
        purchases,
        expenses,
        returns,
      }),
    [sales, creditEntries, customers, suppliers, supplierPayments, purchases, expenses, returns]
  );
}

/** Dashboard figures, all calculated from real records (Module 16). */
export function useDashboardMetrics() {
  // Sales from the API (Module 11), then the browser-saved demo sales.
  const { sales } = useSaleList();
  const products = useProducts();
  const inventory = useInventory();
  const customers = useCustomers();
  const suppliers = useSuppliers();

  return useMemo(() => {
    const today = todayISO();
    const completed = sales.filter((sale) => sale.status === "Completed");
    const todaySales = completed.filter((sale) => sale.date === today);

    const salesToday = todaySales.reduce((total, sale) => total + getSaleTotal(sale), 0);
    const profitToday = salesToday - todaySales.reduce((total, sale) => total + getSaleCost(sale), 0);
    const unitsToday = todaySales.reduce(
      (total, sale) => total + sale.items.reduce((sum, item) => sum + item.quantity, 0),
      0
    );

    // Last 7 days, oldest first.
    const days = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(`${today}T00:00:00Z`);
      date.setUTCDate(date.getUTCDate() - (6 - index));
      return date.toISOString().slice(0, 10);
    });
    const trend = days.map((day) => ({
      day: new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" }),
      amount: completed.filter((sale) => sale.date === day).reduce((total, sale) => total + getSaleTotal(sale), 0),
    }));

    const weekSales = completed.filter((sale) => sale.date >= days[0]);
    const byProduct = new Map<string, { product: string; unitsSold: number; revenue: number }>();
    for (const sale of weekSales) {
      for (const item of sale.items) {
        const row = byProduct.get(item.productId) ?? { product: item.name, unitsSold: 0, revenue: 0 };
        row.unitsSold += item.quantity;
        row.revenue += item.quantity * item.unitPrice;
        byProduct.set(item.productId, row);
      }
    }

    const expiring = getBatchRows(inventory)
      .filter((row) => row.status === "Expiring" && row.balance > 0)
      .map((row) => {
        const product = products.find((item) => item.id === row.productId);
        return {
          id: row.id,
          product: product ? `${product.name} ${product.pack} · ${row.batchNumber}` : row.batchNumber,
          days: row.daysToExpiry,
        };
      });

    return {
      salesToday,
      profitToday,
      unitsToday,
      saleCountToday: todaySales.length,
      lowStock: products.filter((product) => product.isActive && getStockState(product) !== "In stock").length,
      receivables: customers.reduce((total, customer) => total + Math.max(0, customer.outstanding), 0),
      overdueCustomers: customers.filter((customer) => customer.nextDueDate && customer.nextDueDate < today).length,
      payables: suppliers.reduce((total, supplier) => total + supplier.payable, 0),
      expiring,
      trend,
      weekTotal: trend.reduce((total, point) => total + point.amount, 0),
      recentSales: sales.slice(0, 5),
      topProducts: [...byProduct.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 5),
    };
  }, [sales, products, inventory, customers, suppliers]);
}

/** Alerts built from current stock, batches, credit, supplier balances and online orders (Module 18). */
export function useLiveNotifications() {
  const products = useProducts();
  const inventory = useInventory();
  const customers = useCustomers();
  const suppliers = useSuppliers();
  const reads = useLocalStore(notificationReadStore);
  const orders = useLocalStore(orderStore);
  const settings = useBusinessSettings();
  const savedPreferences = useLocalStore(notificationPreferenceStore);
  // Until the user saves their own preferences, expiry alerts follow the longest window in Business Settings.
  const hasOwnPreferences = useSyncExternalStore(
    notificationPreferenceStore.subscribe,
    () => notificationPreferenceStore.getRaw() !== null,
    () => false
  );

  return useMemo(() => {
    const today = todayISO();
    const created = `${today}T08:00:00`;
    const alerts: Omit<NotificationRecord, "readAt">[] = [];
    const preferences = savedPreferences;
    const expiryDays = hasOwnPreferences ? preferences.expiryDays : getLongestExpiryWindow(settings);

    if (preferences.lowStockAlerts) {
      for (const product of products.filter((item) => item.isActive)) {
        const state = getStockState(product);
        if (state === "In stock") continue;
        alerts.push({
          id: `stock-${product.id}-${state}`,
          type: "Stock",
          area: "Inventory",
          createdAt: created,
          message: state === "Out of stock"
            ? `${product.name} ${product.pack} is out of stock`
            : `${product.name} ${product.pack} is low: ${product.stock} left (alert at ${product.lowStockLevel})`,
          targetUrl: "/dashboard/inventory",
        });
      }
    }

    if (preferences.expiryAlerts) {
      for (const row of getBatchRows(inventory)) {
        if (row.balance <= 0) continue;
        const product = products.find((item) => item.id === row.productId);
        const name = product ? `${product.name} batch ${row.batchNumber}` : `Batch ${row.batchNumber}`;
        if (row.status === "Expired") {
          alerts.push({ id: `expired-${row.id}`, type: "Expiry", area: "Inventory", createdAt: created, message: `${name} has expired (${row.balance} units blocked from sale)`, targetUrl: "/dashboard/inventory?view=batches" });
        } else if (row.daysToExpiry <= expiryDays) {
          alerts.push({ id: `expiry-${row.id}`, type: "Expiry", area: "Inventory", createdAt: created, message: `${name} expires in ${row.daysToExpiry} days`, targetUrl: "/dashboard/inventory?view=batches" });
        }
      }
    }

    if (preferences.creditReminders) {
      for (const customer of customers) {
        if (customer.outstanding > customer.creditLimit) {
          alerts.push({ id: `limit-${customer.id}-${customer.outstanding}`, type: "Credit", area: "Finance", createdAt: created, message: `${customer.name} is over the credit limit (${formatCurrency(customer.outstanding)} of ${formatCurrency(customer.creditLimit)})`, targetUrl: `/dashboard/credit-ledger?customer=${customer.id}` });
        }
        if (customer.outstanding > 0 && customer.nextDueDate && customer.nextDueDate < today) {
          alerts.push({ id: `overdue-${customer.id}-${customer.nextDueDate}`, type: "Credit", area: "Finance", createdAt: `${customer.nextDueDate}T09:00:00`, message: `${customer.name} payment overdue since ${customer.nextDueDate} (${formatCurrency(customer.outstanding)})`, targetUrl: `/dashboard/credit-ledger?customer=${customer.id}` });
        }
      }
    }

    if (preferences.supplierReminders) {
      for (const supplier of suppliers.filter((item) => item.payable > 0)) {
        alerts.push({ id: `payable-${supplier.id}-${supplier.payable}`, type: "Supplier", area: "Finance", createdAt: created, message: `${formatCurrency(supplier.payable)} payable to ${supplier.name}`, targetUrl: "/dashboard/payments?view=suppliers" });
      }
    }

    if (preferences.orderAlerts) {
      for (const order of orders.filter((item) => item.status === "Pending")) {
        alerts.push({ id: `order-${order.id}`, type: "Order", area: "Storefront", createdAt: `${order.date.slice(0, 10)}T10:00:00`, message: `New online order ${order.orderNumber} from ${order.customerName} is waiting for confirmation`, targetUrl: `/dashboard/orders?id=${order.id}` });
      }
    }

    return alerts.map((alert) => ({ ...alert, readAt: reads[alert.id] ?? null }));
  }, [products, inventory, customers, suppliers, savedPreferences, hasOwnPreferences, settings, reads, orders]);
}