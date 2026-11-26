import { logAudit } from "@/data/audit-logs/auditLogs";
import {
  inventoryStore,
  saveInventory,
  getBatchBalance,
  todayISO,
  type InventoryStore,
  type StockMovement,
} from "@/data/inventory/ledger";
import { saleStore, getSaleSubtotal, getSaleTotal, type Sale } from "@/data/sales/sales";
import { purchaseStore, type Purchase } from "@/data/purchases/purchases";
import { creditStore } from "@/data/credit-ledger/creditLedger";
import { supplierStore, getSupplierSummary } from "@/data/suppliers/suppliers";
import { supplierPaymentStore } from "@/data/payments/supplierPayments";
import {
  returnStore,
  getReturnedQuantity,
  nextReturnNumber,
  formatReturnCurrency,
  type ReturnCondition,
  type ReturnKind,
  type ReturnRecord,
  type ReturnResolution,
  type RefundMethod,
} from "@/data/returns/returns";

/*
 * Return actions (Module 14): create, approve and reject.
 * Nothing changes in stock or money until a return is approved.
 */

/** One returnable line of the original sale or purchase (product + batch). */
export type ReturnLineOption = {
  productId: string;
  productName: string;
  batchId: string;
  batchNumber: string;
  /** Units sold (customer) or received (supplier) on this line. */
  quantity: number;
  unitValue: number;
  unitCost: number;
};

const round = (value: number) => Math.round(value * 100) / 100;

/** Sale lines split by the batches they came from. Prices include the invoice discount share. */
export function getSaleReturnLines(sale: Sale): ReturnLineOption[] {
  const subtotal = getSaleSubtotal(sale);
  const priceShare = subtotal > 0 ? (subtotal - sale.discount) / subtotal : 1;

  return sale.items.flatMap((item) =>
    item.allocations.map((part) => ({
      productId: item.productId,
      productName: item.name,
      batchId: part.batchId,
      batchNumber: part.batchNumber,
      quantity: part.quantity,
      unitValue: round(item.unitPrice * priceShare),
      unitCost: part.unitCost,
    }))
  );
}

/** Purchase lines with the batch that was created when the purchase was received. */
export function getPurchaseReturnLines(
  purchase: Purchase,
  inventory: InventoryStore,
  productNames: Map<string, string>
): ReturnLineOption[] {
  return purchase.items.flatMap((item) => {
    const batch = inventory.batches.find(
      (entry) =>
        entry.purchaseId === purchase.id &&
        entry.productId === item.productId &&
        entry.batchNumber === item.batchNumber.trim()
    );

    if (!batch) return [];

    return [{
      productId: item.productId,
      productName: productNames.get(item.productId) ?? "Unknown product",
      batchId: batch.id,
      batchNumber: batch.batchNumber,
      quantity: item.quantity,
      unitValue: item.unitCost,
      unitCost: batch.unitCost,
    }];
  });
}

/** Money actually paid on a sale, minus refunds already given or waiting for approval. */
function getRefundableAmount(sale: Sale, returns: ReturnRecord[], excludeId?: string) {
  const paid = sale.paymentMethod === "Credit" ? sale.paidAmount : getSaleTotal(sale);
  const refunded = returns
    .filter(
      (record) =>
        record.id !== excludeId &&
        record.status !== "Rejected" &&
        record.sourceId === sale.id &&
        record.resolution === "Refund"
    )
    .reduce((total, record) => total + record.value, 0);

  return round(paid - refunded);
}

type Source =
  | { kind: "Customer return"; sale: Sale; line: ReturnLineOption; partyId: string | null; partyName: string }
  | { kind: "Supplier return"; purchase: Purchase; line: ReturnLineOption; partyId: string; partyName: string };

/** Finds the original document and line, or returns an error message. */
function findSource(
  type: ReturnKind,
  sourceId: string,
  productId: string,
  batchId: string,
  inventory: InventoryStore,
  productName: string
): Source | string {
  if (type === "Customer return") {
    const sale = saleStore.load().find((item) => item.id === sourceId);
    if (!sale) return "Select the original sales invoice.";
    if (sale.status !== "Completed") return "Only completed sales can be returned.";

    const line = getSaleReturnLines(sale).find(
      (item) => item.productId === productId && item.batchId === batchId
    );
    if (!line) return "This product and batch were not sold on this invoice.";

    return { kind: type, sale, line, partyId: sale.customerId, partyName: sale.customerName };
  }

  const purchase = purchaseStore.load().find((item) => item.id === sourceId);
  if (!purchase) return "Select the original purchase.";
  if (purchase.status !== "Received") return "Only received purchases can be returned to the supplier.";

  const line = getPurchaseReturnLines(purchase, inventory, new Map([[productId, productName]])).find(
    (item) => item.productId === productId && item.batchId === batchId
  );
  if (!line) return "This product and batch were not received on this purchase.";

  const supplier = supplierStore.load().find((item) => item.id === purchase.supplierId);
  return { kind: type, purchase, line, partyId: purchase.supplierId, partyName: supplier?.name ?? "Supplier" };
}

type CheckInput = {
  source: Source;
  quantity: number;
  resolution: ReturnResolution;
  refundMethod?: RefundMethod;
  returns: ReturnRecord[];
  inventory: InventoryStore;
  excludeId?: string;
};

/** Rules checked when a return is created and again when it is approved. */
function checkReturn(input: CheckInput): string | null {
  const { source, quantity, returns, inventory, excludeId } = input;
  const { line } = source;

  if (!Number.isInteger(quantity) || quantity <= 0) return "Quantity must be a whole number above zero.";

  const alreadyReturned = getReturnedQuantity(returns, source.kind === "Customer return" ? source.sale.id : source.purchase.id, line.productId, line.batchId, excludeId);
  const returnable = line.quantity - alreadyReturned;
  if (quantity > returnable) {
    return returnable <= 0
      ? "Everything on this line has already been returned or is waiting for approval."
      : `Only ${returnable} unit(s) of this line can still be returned.`;
  }

  if (input.resolution === "Refund" && !input.refundMethod) return "Select how the money is refunded.";

  const value = round(quantity * line.unitValue);

  if (source.kind === "Customer return") {
    if (input.resolution === "Credit" && !source.partyId) {
      return "Walk-in sales have no credit account. Choose a refund instead.";
    }
    if (input.resolution === "Refund") {
      const refundable = getRefundableAmount(source.sale, returns, excludeId);
      if (value > refundable) {
        return `Only ${formatReturnCurrency(Math.max(0, refundable))} was paid on this invoice and can be refunded. Use "Reduce the customer's credit balance" for the rest.`;
      }
    }
    return null;
  }

  // Supplier return: the units must still be in this batch.
  const inStock = getBatchBalance(line.batchId, inventory.movements);
  if (quantity > inStock) return `Batch ${line.batchNumber} only has ${inStock} unit(s) in stock.`;

  if (input.resolution === "Credit") {
    const supplier = supplierStore.load().find((item) => item.id === source.partyId);
    const payable = supplier
      ? getSupplierSummary(supplier, purchaseStore.load(), supplierPaymentStore.load(), returns.filter((item) => item.id !== excludeId)).payable
      : 0;
    if (value > payable) {
      return `The shop only owes this supplier ${formatReturnCurrency(payable)}. Choose a refund for this return.`;
    }
  }

  return null;
}

export type CreateReturnInput = {
  type: ReturnKind;
  sourceId: string;
  productId: string;
  productName: string;
  batchId: string;
  quantity: number;
  reason: string;
  resolution: ReturnResolution;
  refundMethod?: RefundMethod;
  condition?: ReturnCondition;
  createdBy: string;
};

/** Saves a return request as Pending. Stock and money do not change yet. */
export function createReturn(input: CreateReturnInput): { error: string } | { record: ReturnRecord } {
  const inventory = inventoryStore.load();
  const returns = returnStore.load();

  const source = findSource(input.type, input.sourceId, input.productId, input.batchId, inventory, input.productName);
  if (typeof source === "string") return { error: source };

  if (input.reason.trim().length < 5) return { error: "Please enter a clear reason (at least 5 characters)." };
  if (input.type === "Customer return" && !input.condition) return { error: "Select the condition of the returned units." };

  const error = checkReturn({ source, quantity: input.quantity, resolution: input.resolution, refundMethod: input.refundMethod, returns, inventory });
  if (error) return { error };

  const { line } = source;
  const record: ReturnRecord = {
    id: crypto.randomUUID(),
    returnNumber: nextReturnNumber(returns),
    type: input.type,
    status: "Pending",
    sourceId: input.sourceId,
    reference: source.kind === "Customer return" ? source.sale.invoiceNumber : source.purchase.purchaseNumber,
    partyId: source.partyId,
    partyName: source.partyName,
    productId: line.productId,
    productName: input.productName || line.productName,
    batchId: line.batchId,
    batchNumber: line.batchNumber,
    quantity: input.quantity,
    unitValue: line.unitValue,
    unitCost: line.unitCost,
    value: round(input.quantity * line.unitValue),
    reason: input.reason.trim(),
    resolution: input.resolution,
    refundMethod: input.resolution === "Refund" ? input.refundMethod : undefined,
    condition: input.type === "Customer return" ? input.condition : undefined,
    createdAt: todayISO(),
    createdBy: input.createdBy,
  };

  returnStore.save([record, ...returns]);
  logAudit(input.createdBy, "Return requested", `${record.returnNumber} (${record.type}) for ${record.reference}: ${record.quantity} × ${record.productName}, ${formatReturnCurrency(record.value)}`);

  return { record };
}

/**
 * Approves a pending return and creates the linked reverse entries:
 * stock movements, and a credit-ledger entry for customer credit.
 * Refunds and supplier credits are read from the completed return itself
 * (Payments & Cash and supplier payables), so they are never entered twice.
 */
export function approveReturn(returnId: string, user: string): string | null {
  const returns = returnStore.load();
  const record = returns.find((item) => item.id === returnId);

  if (!record) return "Return not found.";
  if (record.status !== "Pending") return "Only pending returns can be approved.";

  const inventory = inventoryStore.load();
  const source = findSource(record.type, record.sourceId, record.productId, record.batchId, inventory, record.productName);
  if (typeof source === "string") return source;

  const error = checkReturn({ source, quantity: record.quantity, resolution: record.resolution, refundMethod: record.refundMethod, returns, inventory, excludeId: record.id });
  if (error) return error;

  const date = todayISO();
  const movement = (type: StockMovement["type"], quantity: number, reason: string): StockMovement => ({
    id: crypto.randomUUID(),
    date,
    productId: record.productId,
    batchId: record.batchId,
    type,
    quantity,
    reference: record.returnNumber,
    reason,
    recordedBy: user,
  });

  const movements: StockMovement[] =
    record.type === "Supplier return"
      ? [movement("Supplier return", -record.quantity, `Returned to supplier (${record.reference}): ${record.reason}`)]
      : [
          movement("Customer return", record.quantity, `Returned from ${record.reference}: ${record.reason}`),
          // Damaged units are booked in and written off at once, so they never become sellable.
          ...(record.condition === "Damaged"
            ? [movement("Damaged", -record.quantity, `Damaged customer return (${record.returnNumber})`)]
            : []),
        ];

  saveInventory({ ...inventory, movements: [...inventory.movements, ...movements] });

  if (record.type === "Customer return" && record.resolution === "Credit" && record.partyId) {
    creditStore.save([
      ...creditStore.load(),
      {
        id: crypto.randomUUID(),
        customerId: record.partyId,
        date,
        reference: record.returnNumber,
        type: "Return credit",
        amount: -record.value,
        invoiceNumber: record.reference,
        note: record.reason,
        recordedBy: user,
      },
    ]);
  }

  returnStore.save(
    returns.map((item) =>
      item.id === record.id ? { ...item, status: "Completed", completedAt: date, completedBy: user } : item
    )
  );

  logAudit(user, "Return approved", `${record.returnNumber} (${record.type}) for ${record.reference}: ${record.quantity} × ${record.productName}, ${formatReturnCurrency(record.value)} — ${record.resolution}`);
  return null;
}

/** Rejects a pending return. Nothing in stock or money changes. */
export function rejectReturn(returnId: string, reason: string, user: string): string | null {
  const returns = returnStore.load();
  const record = returns.find((item) => item.id === returnId);

  if (!record || record.status !== "Pending") return "Only pending returns can be rejected.";
  if (reason.trim().length < 5) return "Please enter a clear rejection reason (at least 5 characters).";

  returnStore.save(
    returns.map((item) =>
      item.id === record.id
        ? { ...item, status: "Rejected", rejectedAt: todayISO(), rejectedBy: user, rejectReason: reason.trim() }
        : item
    )
  );

  logAudit(user, "Return rejected", `${record.returnNumber} for ${record.reference}: ${reason.trim()}`);
  return null;
}