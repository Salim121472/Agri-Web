/*
 * Stock ledger (Modules 6 & 7).
 * Batches and movements come from the database (GET /api/batches and GET /api/inventory/movements).
 * Stock is never typed in directly: every change is a movement on a batch.
 * Batch balance = sum of its movements. Product stock = balance of its
 * non-expired batches. Sales use FEFO: earliest-expiring sellable batch first.
 */

export type MovementType =
  | "Opening stock"
  | "Purchase"
  | "Sale"
  | "Sale cancelled"
  | "Customer return"
  | "Supplier return"
  | "Damaged"
  | "Expired"
  | "Stock count correction"
  | "Other";

export const adjustmentTypes = [
  "Damaged",
  "Expired",
  "Stock count correction",
  "Other",
] as const;

export type AdjustmentType = (typeof adjustmentTypes)[number];

export type ExpiryStatus = "Safe" | "Expiring" | "Expired";

export type Batch = {
  id: string;
  productId: string;
  batchNumber: string;
  supplierId: string | null;
  purchaseId: string | null;
  manufacturingDate?: string;
  /** ISO date, e.g. 2027-01-10 */
  expiryDate: string;
  receivedDate: string;
  unitCost: number;
};

export type StockMovement = {
  id: string;
  /** ISO date */
  date: string;
  productId: string;
  batchId: string;
  type: MovementType;
  /** Positive = stock in, negative = stock out. */
  quantity: number;
  reference: string;
  reason?: string;
  recordedBy?: string;
};

export type InventoryStore = {
  batches: Batch[];
  movements: StockMovement[];
  /** Batches within this many days of expiry are "Expiring": the longest expiry alert window in Settings. */
  expiryWarningDays?: number;
};

/** Used until the settings have loaded. */
export const EXPIRY_WARNING_DAYS = 60;

export function todayISO() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export function getDaysToExpiry(expiryDate: string) {
  const day = 86_400_000;
  return Math.round(
    (new Date(`${expiryDate}T00:00:00Z`).getTime() -
      new Date(`${todayISO()}T00:00:00Z`).getTime()) /
      day
  );
}

export function getExpiryStatus(expiryDate: string, warningDays = EXPIRY_WARNING_DAYS): ExpiryStatus {
  const days = getDaysToExpiry(expiryDate);
  if (days < 0) return "Expired";
  if (days <= warningDays) return "Expiring";
  return "Safe";
}

export function getBatchBalance(batchId: string, movements: StockMovement[]) {
  return movements
    .filter((movement) => movement.batchId === batchId)
    .reduce((total, movement) => total + movement.quantity, 0);
}

export type BatchRow = Batch & {
  balance: number;
  status: ExpiryStatus;
  daysToExpiry: number;
};

/** Batches with their live balance and expiry status, earliest expiry first. */
export function getBatchRows(store: InventoryStore, productId?: string): BatchRow[] {
  return store.batches
    .filter((batch) => !productId || batch.productId === productId)
    .map((batch) => ({
      ...batch,
      balance: getBatchBalance(batch.id, store.movements),
      status: getExpiryStatus(batch.expiryDate, store.expiryWarningDays),
      daysToExpiry: getDaysToExpiry(batch.expiryDate),
    }))
    .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
}

/** FEFO order: non-expired batches with stock, earliest expiry first. The first one is sold next. */
export function getFefoBatches(store: InventoryStore, productId: string) {
  return getBatchRows(store, productId).filter(
    (batch) => batch.status !== "Expired" && batch.balance > 0
  );
}

export type ProductStock = {
  onHand: number;
  sellable: number;
  expired: number;
};

export function getProductStock(store: InventoryStore, productId: string): ProductStock {
  const rows = getBatchRows(store, productId);
  const expired = rows
    .filter((row) => row.status === "Expired")
    .reduce((total, row) => total + row.balance, 0);
  const onHand = rows.reduce((total, row) => total + row.balance, 0);

  return { onHand, sellable: onHand - expired, expired };
}

export type MovementRow = StockMovement & {
  batchNumber: string;
  /** Product balance (all batches) right after this movement. */
  balance: number;
};

/** Movement history, newest first, with the running product balance. */
export function getMovementRows(store: InventoryStore, productId?: string): MovementRow[] {
  const running = new Map<string, number>();

  const rows = store.movements
    .map((movement, index) => ({ movement, index }))
    .sort(
      (a, b) =>
        a.movement.date.localeCompare(b.movement.date) || a.index - b.index
    )
    .map(({ movement }) => {
      const balance = (running.get(movement.productId) ?? 0) + movement.quantity;
      running.set(movement.productId, balance);

      return {
        ...movement,
        balance,
        batchNumber:
          store.batches.find((batch) => batch.id === movement.batchId)?.batchNumber ?? "—",
      };
    })
    .filter((row) => !productId || row.productId === productId);

  return rows.reverse();
}

/** Batch numbers must be unique per product. */
export function isBatchNumberTaken(
  store: InventoryStore,
  productId: string,
  batchNumber: string
) {
  return store.batches.some(
    (batch) =>
      batch.productId === productId &&
      batch.batchNumber.toLowerCase() === batchNumber.trim().toLowerCase()
  );
}