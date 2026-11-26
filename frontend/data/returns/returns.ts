import { createLocalStore } from "@/lib/localStore";

/*
 * Returns & adjustments (Module 14).
 * A return never deletes or edits the original sale or purchase.
 * It starts as "Pending" (nothing changes yet). When an Owner/Manager approves it,
 * linked reverse entries are created:
 *   - Customer return: stock comes back to the same batch (or is written off as damaged),
 *     and money is refunded or taken off the customer's credit balance.
 *   - Supplier return: stock leaves the batch, and the supplier refunds money
 *     or the amount is taken off what we owe them.
 * The functions that make these changes are in returnActions.ts.
 */

export type ReturnKind = "Customer return" | "Supplier return";

export const returnKinds: ReturnKind[] = ["Customer return", "Supplier return"];

export type ReturnStatus = "Pending" | "Completed" | "Rejected";

export const returnStatuses: ReturnStatus[] = ["Pending", "Completed", "Rejected"];

export type ReturnResolution = "Refund" | "Credit" | "No financial adjustment";

export type RefundMethod = "Cash" | "Bank" | "Card";

export const refundMethods: RefundMethod[] = ["Cash", "Bank", "Card"];

/** Customer returns only: what happens to the returned units. */
export type ReturnCondition = "Restock" | "Damaged";

export type ReturnRecord = {
  id: string;
  returnNumber: string;
  type: ReturnKind;
  status: ReturnStatus;
  /** Sale id (customer return) or purchase id (supplier return). */
  sourceId: string;
  /** Invoice number (INV-…) or purchase number (PUR-…). */
  reference: string;
  /** Customer id or supplier id. Null for walk-in customers. */
  partyId: string | null;
  partyName: string;
  productId: string;
  productName: string;
  batchId: string;
  batchNumber: string;
  quantity: number;
  /** Price per unit from the original invoice (after invoice discount) or purchase cost. */
  unitValue: number;
  /** Batch cost per unit, used for profit reports. */
  unitCost: number;
  value: number;
  reason: string;
  resolution: ReturnResolution;
  refundMethod?: RefundMethod;
  condition?: ReturnCondition;
  /** ISO date */
  createdAt: string;
  createdBy: string;
  completedAt?: string;
  completedBy?: string;
  rejectedAt?: string;
  rejectedBy?: string;
  rejectReason?: string;
};

export const returnStore = createLocalStore<ReturnRecord[]>(
  "agribusiness-demo-returns-v1",
  [],
  Array.isArray
);

/** Labels shown in forms and details, worded for each return type. */
export const resolutionLabels: Record<ReturnKind, Record<ReturnResolution, string>> = {
  "Customer return": {
    Refund: "Refund money to the customer",
    Credit: "Reduce the customer's credit balance",
    "No financial adjustment": "No money change",
  },
  "Supplier return": {
    Refund: "Supplier refunds money to the shop",
    Credit: "Reduce what the shop owes the supplier",
    "No financial adjustment": "No money change",
  },
};

export const conditionLabels: Record<ReturnCondition, string> = {
  Restock: "Good condition — back to sellable stock",
  Damaged: "Damaged — kept out of sellable stock",
};

export const returnStatusTones: Record<ReturnStatus, "success" | "warning" | "neutral"> = {
  Pending: "warning",
  Completed: "success",
  Rejected: "neutral",
};

export function formatReturnCurrency(amount: number): string {
  return `Rs. ${amount.toLocaleString("en-PK", { maximumFractionDigits: 2 })}`;
}

/** Units already returned (or waiting for approval) for one line of a sale or purchase. */
export function getReturnedQuantity(
  returns: ReturnRecord[],
  sourceId: string,
  productId: string,
  batchId: string,
  excludeId?: string
) {
  return returns
    .filter(
      (record) =>
        record.id !== excludeId &&
        record.status !== "Rejected" &&
        record.sourceId === sourceId &&
        record.productId === productId &&
        record.batchId === batchId
    )
    .reduce((total, record) => total + record.quantity, 0);
}

/** Return numbers keep counting up: RET-0001, RET-0002 … */
export function nextReturnNumber(returns: ReturnRecord[]) {
  const last = returns.reduce(
    (max, record) => Math.max(max, Number(record.returnNumber.replace(/\D/g, "")) || 0),
    0
  );

  return `RET-${String(last + 1).padStart(4, "0")}`;
}