import { BatchesController } from '../batches/batches.controller';
import { CreditLedgerController } from '../credit-ledger/credit-ledger.controller';
import { CustomersController } from '../customers/customers.controller';
import { ExpensesController } from '../expenses/expenses.controller';
import { InventoryController } from '../inventory/inventory.controller';
import { OrdersController } from '../orders/orders.controller';
import { CashController } from '../payments/cash.controller';
import { formatMoney, isoFromDate } from '../payments/payments.dates';
import { SupplierPaymentsController } from '../payments/supplier-payments.controller';
import type { PrismaService } from '../prisma/prisma.service';
import { ProductsController } from '../products/products.controller';
import { purchaseTotal } from '../purchases/purchase-totals';
import { PurchasesController } from '../purchases/purchases.controller';
import { ReturnsController } from '../returns/returns.controller';
import { SalesController } from '../sales/sales.controller';
import { SuppliersController } from '../suppliers/suppliers.controller';
import { UsersController } from '../users/users.controller';

/*
 * Module 19 — which actions are audited, and what is written about each one.
 * A rule belongs to a controller method. AuditInterceptor runs it after the method succeeded.
 * If a method is renamed or removed, this file stops compiling, so an action is never lost silently.
 */

/** The fields of a record that are compared before and after an edit, with the names people read. */
export type Snapshot = Record<string, string | number | boolean | null>;
export type AuditChange = { field: string; from: Snapshot[string]; to: Snapshot[string] };
export type AuditEntry = { event: string; entityId: string; details: string; changes?: AuditChange[] };

type AnyMethod = (...args: never[]) => unknown;
type RuleContext<Method extends AnyMethod> = {
  /** What the API answered. */
  response: Awaited<ReturnType<Method>>;
  /** The record's id in the address (/:id), "" when there is none. */
  id: string;
  /** Old → new values (only for rules with a snapshot). */
  changes: AuditChange[];
  prisma: PrismaService;
};
export type AuditRule<Method extends AnyMethod = AnyMethod> = {
  entity: string;
  /** Loads the record before and after the action. Nothing is written when nothing changed. */
  snapshot?: (prisma: PrismaService, id: string) => Promise<Snapshot | null>;
  describe: (context: RuleContext<Method>) => AuditEntry | Promise<AuditEntry>;
};

const money = (value: number) => `Rs. ${formatMoney(value)}`;
const show = (value: Snapshot[string]) =>
  value === null || value === '' ? 'empty' : value === true ? 'yes' : value === false ? 'no' : typeof value === 'number' ? formatMoney(value) : value;
/** "Selling price: 1,300 → 1,350, Status: Active → Inactive" */
const list = (changes: AuditChange[]) => changes.map(({ field, from, to }) => `${field}: ${show(from)} → ${show(to)}`).join(', ');
const activeLabel = (status: string) => (status === 'ACTIVE' ? 'Active' : 'Inactive');

async function customerName(prisma: PrismaService, id: string) {
  const customer = await prisma.customer.findUnique({ where: { id }, select: { name: true } });
  return customer?.name ?? 'Unknown customer';
}

// ─── What is compared before and after an edit ───────────────────────────────

async function productSnapshot(prisma: PrismaService, id: string): Promise<Snapshot | null> {
  const product = await prisma.product.findUnique({
    where: { id },
    include: {
      category: { select: { name: true } },
      brand: { select: { name: true } },
      manufacturer: { select: { name: true } },
    },
  });
  if (!product) return null;
  return {
    'Selling price': Number(product.sellingPrice),
    'Cost price': Number(product.costPrice),
    Status: activeLabel(product.status),
    Name: product.name,
    SKU: product.sku,
    Barcode: product.barcode,
    Category: product.category.name,
    Brand: product.brand?.name ?? null,
    Manufacturer: product.manufacturer?.name ?? null,
    'Pack size': product.packSize,
    Unit: product.unit,
    'Low-stock level': product.lowStockLevel,
    'Active ingredient': product.activeIngredient,
    'Target crop': product.targetCrop,
    'Target problem': product.targetProblem,
    'Usage information': product.description,
    'Label verified': product.labelVerified,
    'On website': product.isPublished,
    Featured: product.isFeatured,
  };
}

async function purchaseSnapshot(prisma: PrismaService, id: string): Promise<Snapshot | null> {
  const purchase = await prisma.purchase.findUnique({
    where: { id },
    include: {
      supplier: { select: { name: true } },
      items: { orderBy: { sortOrder: 'asc' }, include: { product: { select: { name: true, packSize: true } } } },
    },
  });
  if (!purchase) return null;
  return {
    Total: purchaseTotal(purchase),
    Supplier: purchase.supplier.name,
    'Supplier invoice': purchase.supplierInvoice,
    'Invoice date': isoFromDate(purchase.invoiceDate),
    Items: purchase.items
      .map(
        (item) =>
          `${item.product.name} ${item.product.packSize} × ${item.quantity} at ${formatMoney(Number(item.unitCost))} (batch ${item.batchNumber}, expires ${isoFromDate(item.expiryDate)})`,
      )
      .join('; '),
    Discount: Number(purchase.discount),
    'Additional costs': Number(purchase.additionalCosts),
    'Amount paid': Number(purchase.paidAmount),
    'Payment method': purchase.paymentMethod,
    Notes: purchase.notes,
  };
}

async function customerSnapshot(prisma: PrismaService, id: string): Promise<Snapshot | null> {
  const customer = await prisma.customer.findUnique({ where: { id } });
  if (!customer) return null;
  return {
    'Credit limit': Number(customer.creditLimit),
    Status: activeLabel(customer.status),
    Name: customer.name,
    Phone: customer.phone,
    Area: customer.area,
    Email: customer.email,
    Address: customer.address,
    Notes: customer.notes,
  };
}

async function supplierSnapshot(prisma: PrismaService, id: string): Promise<Snapshot | null> {
  const supplier = await prisma.supplier.findUnique({ where: { id } });
  if (!supplier) return null;
  return {
    'Opening payable': Number(supplier.openingPayable),
    Status: activeLabel(supplier.status),
    Name: supplier.name,
    Company: supplier.company,
    Phone: supplier.phone,
    WhatsApp: supplier.whatsapp,
    Email: supplier.email,
    Address: supplier.address,
  };
}

/** The role is not here: "User role changed" is already saved as an account event (Module 2). */
async function staffSnapshot(prisma: PrismaService, id: string): Promise<Snapshot | null> {
  const user = await prisma.user.findUnique({ where: { id }, select: { name: true, email: true, phone: true } });
  return user && { Name: user.name, Email: user.email, Phone: user.phone };
}

// ─── Rules ───────────────────────────────────────────────────────────────────

export const AUDIT_RULES = new Map<unknown, AuditRule>();

function audit<Method extends AnyMethod>(method: Method, rule: AuditRule<Method>) {
  AUDIT_RULES.set(method, rule as unknown as AuditRule);
}

// Products (Module 5)
audit(ProductsController.prototype.create, {
  entity: 'Product',
  describe: ({ response }) => ({
    event: 'Product added',
    entityId: response.id,
    details: `${response.name} ${response.pack} (${response.sku}), selling price ${money(response.price)}`,
  }),
});
audit(ProductsController.prototype.update, {
  entity: 'Product',
  snapshot: productSnapshot,
  describe: ({ response, changes }) => ({
    event: changes.some(({ field }) => field === 'Selling price' || field === 'Cost price') ? 'Product price changed' : 'Product edited',
    entityId: response.id,
    details: `${response.name} ${response.pack}: ${list(changes)}`,
  }),
});
audit(ProductsController.prototype.setStatus, {
  entity: 'Product',
  snapshot: productSnapshot,
  describe: ({ response, changes }) => ({
    event: 'Product status changed',
    entityId: response.id,
    details: `${response.name} ${response.pack}: ${list(changes)}`,
  }),
});

// Stock (Modules 6 and 7)
audit(BatchesController.prototype.createOpening, {
  entity: 'Stock',
  describe: ({ response: { reference, batch } }) => ({
    event: 'Opening stock added',
    entityId: batch.id,
    details: `${reference}: ${batch.productName} ${batch.productPack} batch ${batch.batchNumber}, ${batch.balance} units`,
  }),
});
audit(InventoryController.prototype.createAdjustment, {
  entity: 'Stock',
  describe: ({ response }) => {
    const { movement, previousBalance, newBalance } = response;
    return {
      event: 'Stock adjustment',
      entityId: movement.batchId,
      details: `${response.reference} ${movement.type}: ${movement.productName} ${movement.productPack} batch ${movement.batchNumber} ${previousBalance} → ${newBalance} (${movement.reason ?? 'no reason'})`,
      changes: [{ field: 'Batch stock', from: previousBalance, to: newBalance }],
    };
  },
});

// Purchases (Module 9)
audit(PurchasesController.prototype.update, {
  entity: 'Purchase',
  snapshot: purchaseSnapshot,
  describe: ({ response, changes }) => ({
    event: 'Purchase edited',
    entityId: response.id,
    details: `${response.purchaseNumber}: ${list(changes)}`,
  }),
});
audit(PurchasesController.prototype.receive, {
  entity: 'Purchase',
  describe: ({ response }) => ({
    event: 'Purchase received',
    entityId: response.id,
    details: `${response.purchaseNumber} from ${response.supplierName}: ${response.totalQuantity} units in ${response.items.length} batches, total ${money(response.total)}`,
  }),
});
audit(PurchasesController.prototype.cancel, {
  entity: 'Purchase',
  describe: ({ response }) => ({
    event: 'Purchase cancelled',
    entityId: response.id,
    details: `${response.purchaseNumber} from ${response.supplierName} (${money(response.total)})${response.cancelReason ? `: ${response.cancelReason}` : ''}`,
  }),
});

// Sales (Module 11)
audit(SalesController.prototype.cancel, {
  entity: 'Sale',
  describe: ({ response }) => ({
    event: 'Sale cancelled',
    entityId: response.id,
    details: `${response.invoiceNumber} of ${response.customerName} (${money(response.total)}): ${response.cancelReason ?? 'no reason'}`,
  }),
});

// Online orders (Module 22)
audit(OrdersController.prototype.cancel, {
  entity: 'Online order',
  describe: ({ response }) => ({
    event: 'Online order cancelled',
    entityId: response.id,
    details: `${response.orderNumber} of ${response.customerName} (${money(response.total)}): ${response.cancelReason ?? 'no reason'}`,
  }),
});

// Order fulfillment (Module 23)
audit(OrdersController.prototype.recordPayment, {
  entity: 'Online order',
  describe: ({ response }) => ({
    event: 'Online order payment received',
    entityId: response.id,
    details: `${response.orderNumber} of ${response.customerName}: ${money(response.total)} (${response.paymentMethod}), reference ${response.paymentReference ?? 'none'}`,
  }),
});
audit(OrdersController.prototype.returnOrder, {
  entity: 'Online order',
  describe: ({ response }) => ({
    event: 'Online order returned',
    entityId: response.id,
    details: `${response.orderNumber} of ${response.customerName}, invoice ${response.invoiceNumber ?? 'none'} (${money(response.total)}): ${response.cancelReason ?? 'no reason'}`,
  }),
});

// Returns and refunds (Module 14)
audit(ReturnsController.prototype.create, {
  entity: 'Return',
  describe: ({ response }) => ({
    event: 'Return requested',
    entityId: response.id,
    details: `${response.returnNumber} (${response.type}) for ${response.reference}: ${response.totalQuantity} units, ${money(response.value)} — ${response.reason}`,
  }),
});
audit(ReturnsController.prototype.approve, {
  entity: 'Return',
  describe: ({ response }) => ({
    event: 'Return approved',
    entityId: response.id,
    details: `${response.returnNumber} (${response.type}) for ${response.reference}: ${money(response.value)}, ${response.resolution}${response.refundMethod ? ` by ${response.refundMethod}` : ''}`,
  }),
});
audit(ReturnsController.prototype.reject, {
  entity: 'Return',
  describe: ({ response }) => ({
    event: 'Return rejected',
    entityId: response.id,
    details: `${response.returnNumber} for ${response.reference} (${money(response.value)}): ${response.rejectReason ?? 'no reason'}`,
  }),
});

// Customer credit (Module 12)
audit(CreditLedgerController.prototype.recordPayment, {
  entity: 'Customer payment',
  describe: async ({ response, prisma }) => ({
    event: 'Customer payment received',
    entityId: response.id,
    details: `${response.reference}: ${money(Math.abs(response.amount))} from ${await customerName(prisma, response.customerId)} (${response.method})`,
  }),
});
audit(CreditLedgerController.prototype.addOpeningBalance, {
  entity: 'Customer payment',
  describe: async ({ response, prisma }) => ({
    event: 'Opening balance added',
    entityId: response.id,
    details: `${response.reference}: ${money(Math.abs(response.amount))} for ${await customerName(prisma, response.customerId)}`,
  }),
});
audit(CreditLedgerController.prototype.reverse, {
  entity: 'Customer payment',
  describe: async ({ response, prisma }) => ({
    event: `${response.type} reversed`,
    entityId: response.id,
    details: `${response.reference}: ${money(Math.abs(response.amount))} of ${await customerName(prisma, response.customerId)} — ${'reverseReason' in response ? response.reverseReason : 'no reason'}`,
  }),
});

// Supplier payments and cash (Module 13)
audit(SupplierPaymentsController.prototype.create, {
  entity: 'Supplier payment',
  describe: ({ response }) => ({
    event: 'Supplier payment recorded',
    entityId: response.id,
    details: `${response.reference}: ${money(response.amount)} to ${response.supplierName} (${response.method})`,
  }),
});
audit(SupplierPaymentsController.prototype.reverse, {
  entity: 'Supplier payment',
  describe: ({ response }) => ({
    event: 'Supplier payment reversed',
    entityId: response.id,
    details: `${response.reference}: ${money(response.amount)} to ${response.supplierName} — ${response.reverseReason ?? 'no reason'}`,
  }),
});
audit(CashController.prototype.close, {
  entity: 'Cash day',
  describe: ({ response: { date, closure } }) => ({
    event: 'Cash day closed',
    entityId: date,
    details: `${date}: expected ${money(closure?.expectedCash ?? 0)}, counted ${money(closure?.countedCash ?? 0)}, difference ${money(closure?.variance ?? 0)}${closure?.notes ? ` (${closure.notes})` : ''}`,
  }),
});

// Expenses (Module 15)
audit(ExpensesController.prototype.create, {
  entity: 'Expense',
  describe: ({ response }) => ({
    event: 'Expense added',
    entityId: response.id,
    details: `${response.reference} ${response.category}: ${response.description}, ${money(response.amount)} (${response.paidVia})`,
  }),
});
audit(ExpensesController.prototype.reverse, {
  entity: 'Expense',
  describe: ({ response }) => ({
    event: 'Expense reversed',
    entityId: response.id,
    details: `${response.reference} ${response.description}, ${money(response.amount)}: ${response.reverseReason ?? 'no reason'}`,
  }),
});

// Customers (Module 10) and suppliers (Module 8)
for (const method of [CustomersController.prototype.update, CustomersController.prototype.setStatus]) {
  audit(method, {
    entity: 'Customer',
    snapshot: customerSnapshot,
    describe: ({ response, changes }) => ({
      event: changes.some(({ field }) => field === 'Credit limit') ? 'Credit limit changed' : 'Customer edited',
      entityId: response.id,
      details: `${response.name}: ${list(changes)}`,
    }),
  });
}
for (const method of [SuppliersController.prototype.update, SuppliersController.prototype.setStatus]) {
  audit(method, {
    entity: 'Supplier',
    snapshot: supplierSnapshot,
    describe: ({ response, changes }) => ({
      event: 'Supplier edited',
      entityId: response.id,
      details: `${response.name}: ${list(changes)}`,
    }),
  });
}

// Staff (Module 2). Role, status, invitations and sessions are account events: see security-event-labels.ts.
audit(UsersController.prototype.update, {
  entity: 'Staff',
  snapshot: staffSnapshot,
  describe: ({ response, changes }) => ({
    event: 'Staff details changed',
    entityId: response.id,
    details: `${response.name}: ${list(changes)}`,
  }),
});