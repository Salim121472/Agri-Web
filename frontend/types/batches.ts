import type { ExpiryStatus } from "@/data/inventory/ledger";

/*
 * Module 6 API shapes (NestJS /api/batches).
 * They match backend/src/batches/batches.service.ts and dto/batches.dto.ts.
 */

/** One batch from GET /api/batches — the frontend BatchRow plus product name, pack and SKU. */
export type ApiBatch = {
  id: string;
  productId: string;
  productName: string;
  productPack: string;
  productSku: string;
  batchNumber: string;
  /** From the received purchase, or chosen for opening stock. Null = not known. */
  supplierId: string | null;
  purchaseId: string | null;
  /** YYYY-MM-DD, only when known. */
  manufacturingDate?: string;
  expiryDate: string;
  receivedDate: string;
  /** Only sent to roles with "products.cost". */
  unitCost?: number;
  /** Units in the batch now (sum of its stock ledger rows). */
  balance: number;
  status: ExpiryStatus;
  daysToExpiry: number;
  /** First batch in FEFO order for its product. */
  isNextToSell: boolean;
  createdAt: string;
};

/** GET /api/batches?productId=&status=&hideEmpty= — all optional. */
export type BatchListQuery = {
  productId?: string;
  status?: ExpiryStatus;
  hideEmpty?: boolean;
};

/** POST /api/batches — Add opening stock batch. */
export type OpeningBatchRequest = {
  productId: string;
  batchNumber: string;
  /** YYYY-MM-DD, leave out when not known. */
  manufacturingDate?: string;
  expiryDate: string;
  quantity: number;
  /** Who supplied this stock, leave out when not known. */
  supplierId?: string;
  /** Only roles with "products.cost" may send it; others get the product's cost price. */
  unitCost?: number;
};

export type OpeningBatchResponse = {
  /** e.g. "OPEN-0001" */
  reference: string;
  batch: ApiBatch;
};

/** GET /api/batches/stock — one row per product that has batches. */
export type BatchStockRow = {
  productId: string;
  onHand: number;
  sellable: number;
  expired: number;
};

/** GET /api/batches/expiry-alerts?days= */
export type ExpiryAlertsResponse = {
  days: number;
  expiredCount: number;
  expiringCount: number;
  batches: ApiBatch[];
};