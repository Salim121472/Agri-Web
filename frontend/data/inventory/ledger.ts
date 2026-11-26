import { createLocalStore } from "@/lib/localStore";
import { logAudit } from "@/data/audit-logs/auditLogs";

/*
 * Stock ledger (Modules 6 & 7).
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
};

/** Batches within this many days of expiry are "Expiring". */
export const EXPIRY_WARNING_DAYS = 60;

const seedBatches: Batch[] = [
  { id: "b-001", productId: "1", batchNumber: "B-2026-114", supplierId: "1", purchaseId: null, expiryDate: "2026-12-30", receivedDate: "2026-06-10", unitCost: 1100 },
  { id: "b-002", productId: "1", batchNumber: "B-2026-119", supplierId: "1", purchaseId: null, expiryDate: "2028-12-15", receivedDate: "2026-08-02", unitCost: 1100 },
  { id: "b-003", productId: "2", batchNumber: "B-2026-210", supplierId: "1", purchaseId: null, expiryDate: "2028-03-12", receivedDate: "2026-08-02", unitCost: 1650 },
  { id: "b-004", productId: "3", batchNumber: "B-2026-088", supplierId: "2", purchaseId: "pur-240", expiryDate: "2027-01-10", receivedDate: "2026-10-05", unitCost: 800 },
  { id: "b-005", productId: "4", batchNumber: "B-2026-044", supplierId: "1", purchaseId: null, expiryDate: "2028-06-30", receivedDate: "2026-07-15", unitCost: 3800 },
  { id: "b-006", productId: "4", batchNumber: "B-2026-051", supplierId: "2", purchaseId: "pur-240", expiryDate: "2028-08-30", receivedDate: "2026-10-05", unitCost: 3800 },
  { id: "b-007", productId: "5", batchNumber: "B-2025-412", supplierId: "3", purchaseId: null, expiryDate: "2026-09-10", receivedDate: "2025-11-20", unitCost: 900 },
  { id: "b-008", productId: "6", batchNumber: "B-2026-302", supplierId: "3", purchaseId: null, expiryDate: "2028-02-15", receivedDate: "2026-07-01", unitCost: 1400 },
];

const opening = (n: number, batch: Batch, quantity: number): StockMovement => ({
  id: `m-open-${n}`,
  date: "2026-10-01",
  productId: batch.productId,
  batchId: batch.id,
  type: "Opening stock",
  quantity,
  reference: `OPEN-${String(n).padStart(4, "0")}`,
});

const seedMovements: StockMovement[] = [
  opening(1, seedBatches[0], 20),
  opening(2, seedBatches[1], 109),
  opening(3, seedBatches[2], 44),
  opening(4, seedBatches[4], 50),
  opening(5, seedBatches[6], 6),
  opening(6, seedBatches[7], 36),
  { id: "m-pur-1", date: "2026-10-05", productId: "3", batchId: "b-004", type: "Purchase", quantity: 12, reference: "PUR-000240" },
  { id: "m-pur-2", date: "2026-10-05", productId: "4", batchId: "b-006", type: "Purchase", quantity: 35, reference: "PUR-000240" },
];

export const inventoryStore = createLocalStore<InventoryStore>(
  "agribusiness-demo-inventory-v1",
  { batches: seedBatches, movements: seedMovements },
  (value) =>
    typeof value === "object" &&
    value !== null &&
    Array.isArray((value as InventoryStore).batches) &&
    Array.isArray((value as InventoryStore).movements)
);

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

export function getExpiryStatus(expiryDate: string): ExpiryStatus {
  const days = getDaysToExpiry(expiryDate);
  if (days < 0) return "Expired";
  if (days <= EXPIRY_WARNING_DAYS) return "Expiring";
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
      status: getExpiryStatus(batch.expiryDate),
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

export type FefoAllocation = { batchId: string; batchNumber: string; quantity: number; unitCost: number };

/**
 * Splits a sale quantity across batches in FEFO order (earliest expiry first).
 * Expired batches are never used. Returns null when there is not enough sellable stock.
 */
export function allocateFefo(
  store: InventoryStore,
  productId: string,
  quantity: number
): FefoAllocation[] | null {
  let remaining = quantity;
  const allocations: FefoAllocation[] = [];

  for (const batch of getFefoBatches(store, productId)) {
    if (remaining <= 0) break;
    const take = Math.min(batch.balance, remaining);
    allocations.push({ batchId: batch.id, batchNumber: batch.batchNumber, quantity: take, unitCost: batch.unitCost });
    remaining -= take;
  }

  return remaining > 0 ? null : allocations;
}

export function saveInventory(store: InventoryStore) {
  inventoryStore.save(store);
}

function nextReference(prefix: string, movements: StockMovement[]) {
  const count = new Set(
    movements
      .filter((movement) => movement.reference.startsWith(prefix))
      .map((movement) => movement.reference)
  ).size;

  return `${prefix}${String(count + 1).padStart(4, "0")}`;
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

export type AdjustmentInput = {
  batchId: string;
  type: AdjustmentType;
  /** Signed change: negative removes stock. */
  quantity: number;
  reason: string;
  recordedBy: string;
};

/** Records a stock adjustment as a ledger movement. Returns an error message or the reference. */
export function recordAdjustment(input: AdjustmentInput): { error: string } | { reference: string } {
  const store = inventoryStore.load();
  const batch = store.batches.find((item) => item.id === input.batchId);

  if (!batch) return { error: "Select a valid batch." };
  if (!Number.isInteger(input.quantity) || input.quantity === 0) {
    return { error: "Enter a whole quantity that is not zero." };
  }
  if (input.type !== "Stock count correction" && input.type !== "Other" && input.quantity > 0) {
    return { error: `${input.type} stock can only be removed, not added.` };
  }
  if (input.reason.trim().length < 5) {
    return { error: "Please enter a clear reason (at least 5 characters)." };
  }

  const balance = getBatchBalance(batch.id, store.movements);
  if (balance + input.quantity < 0) {
    return { error: `This batch only has ${balance} units. Stock cannot go below zero.` };
  }

  const reference = nextReference("ADJ-", store.movements);

  saveInventory({
    ...store,
    movements: [
      ...store.movements,
      {
        id: crypto.randomUUID(),
        date: todayISO(),
        productId: batch.productId,
        batchId: batch.id,
        type: input.type,
        quantity: input.quantity,
        reference,
        reason: input.reason.trim(),
        recordedBy: input.recordedBy,
      },
    ],
  });

  logAudit(
    input.recordedBy,
    "Stock adjustment",
    `${reference} ${input.type}: batch ${batch.batchNumber} ${balance} → ${balance + input.quantity} (${input.reason.trim()})`
  );

  return { reference };
}

export type OpeningBatchInput = {
  productId: string;
  supplierId: string | null;
  batchNumber: string;
  manufacturingDate?: string;
  expiryDate: string;
  quantity: number;
  unitCost: number;
  recordedBy: string;
};

/** Opening stock for setup (stock that was already in the shop before the system). */
export function addOpeningBatch(input: OpeningBatchInput): { error: string } | { reference: string } {
  const store = inventoryStore.load();

  if (!input.productId) return { error: "Select a product." };
  if (!input.batchNumber.trim()) return { error: "Enter the batch number." };
  if (isBatchNumberTaken(store, input.productId, input.batchNumber)) {
    return { error: "This product already has a batch with that number." };
  }
  if (!input.expiryDate) return { error: "Enter the expiry date." };
  if (input.manufacturingDate && input.expiryDate <= input.manufacturingDate) {
    return { error: "Expiry date must be after the manufacturing date." };
  }
  if (!Number.isInteger(input.quantity) || input.quantity <= 0) {
    return { error: "Quantity must be a whole number above zero." };
  }
  if (!Number.isFinite(input.unitCost) || input.unitCost < 0) {
    return { error: "Enter a valid unit cost." };
  }

  const batch: Batch = {
    id: crypto.randomUUID(),
    productId: input.productId,
    batchNumber: input.batchNumber.trim(),
    supplierId: input.supplierId,
    purchaseId: null,
    manufacturingDate: input.manufacturingDate || undefined,
    expiryDate: input.expiryDate,
    receivedDate: todayISO(),
    unitCost: input.unitCost,
  };

  const reference = nextReference("OPEN-", store.movements);

  saveInventory({
    batches: [...store.batches, batch],
    movements: [
      ...store.movements,
      {
        id: crypto.randomUUID(),
        date: todayISO(),
        productId: batch.productId,
        batchId: batch.id,
        type: "Opening stock",
        quantity: input.quantity,
        reference,
        recordedBy: input.recordedBy,
      },
    ],
  });

  return { reference };
}