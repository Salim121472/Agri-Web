import type { AdjustmentType, MovementType } from "@/data/inventory/ledger";

/*
 * Module 7 API shapes (NestJS /api/inventory).
 * They match backend/src/inventory/inventory.service.ts and dto/inventory.dto.ts.
 */

/** One stock movement from GET /api/inventory/movements — the frontend MovementRow plus product name and SKU. */
export type ApiMovement = {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  productId: string;
  productName: string;
  productPack: string;
  productSku: string;
  batchId: string;
  batchNumber: string;
  type: MovementType;
  /** Positive = stock in, negative = stock out. */
  quantity: number;
  /** e.g. "OPEN-0001", "ADJ-0003" */
  reference: string;
  reason?: string;
  /** Name of the user who recorded it. */
  recordedBy?: string;
  recordedById: string | null;
  /** Product balance (all batches) right after this movement. */
  balance: number;
  createdAt: string;
};

/** GET /api/inventory/movements?productId=&batchId=&type=&from=&to=&limit= — all optional. */
export type MovementListQuery = {
  productId?: string;
  batchId?: string;
  type?: MovementType;
  from?: string;
  to?: string;
  limit?: number;
};

/** POST /api/inventory/adjustments — New stock adjustment. */
export type AdjustmentRequest = {
  batchId: string;
  type: AdjustmentType;
  /** Signed change: negative removes stock. */
  quantity: number;
  reason: string;
};

export type AdjustmentResponse = {
  /** e.g. "ADJ-0001" */
  reference: string;
  previousBalance: number;
  newBalance: number;
  movement: ApiMovement;
};

export type StockState = "In stock" | "Low stock" | "Out of stock";

/** One product from GET /api/inventory/stock. */
export type ApiProductStock = {
  productId: string;
  productName: string;
  productPack: string;
  productSku: string;
  isActive: boolean;
  lowStockLevel: number;
  onHand: number;
  sellable: number;
  expired: number;
  batchesInStock: number;
  state: StockState;
};

/** GET /api/inventory/low-stock */
export type LowStockResponse = {
  lowCount: number;
  outCount: number;
  products: ApiProductStock[];
};