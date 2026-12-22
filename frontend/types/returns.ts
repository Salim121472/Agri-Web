import type {
  RefundMethod,
  ReturnCondition,
  ReturnKind,
  ReturnResolution,
  ReturnStatus,
} from "@/data/returns/returns";

/*
 * Module 14 API shapes (NestJS /api/returns).
 * They match backend/src/returns/returns.service.ts and dto/returns.dto.ts.
 */

/** One returned product line. `unitCost` only for roles with "products.cost". */
export type ApiReturnItem = {
  id: string;
  productId: string;
  productName: string;
  productSku: string;
  batchId: string;
  batchNumber: string;
  quantity: number;
  /** Price per unit on the original invoice, after its discount. */
  unitValue: number;
  unitCost?: number;
  value: number;
  /** Customer returns only. */
  condition?: ReturnCondition;
};

/** One return from GET /api/returns or GET /api/returns/:id. */
export type ApiReturn = {
  id: string;
  returnNumber: string;
  type: ReturnKind;
  status: ReturnStatus;
  /** Sale id (customer return) or purchase id (supplier return). */
  sourceId: string;
  reference: string;
  partyId: string | null;
  partyName: string;
  items: ApiReturnItem[];
  totalQuantity: number;
  value: number;
  reason: string;
  resolution: ReturnResolution;
  refundMethod?: RefundMethod;
  createdAt: string;
  createdBy: string;
  completedAt?: string;
  completedBy?: string;
  rejectedAt?: string;
  rejectedBy?: string;
  rejectReason?: string;
};

/** GET /api/returns/source?type=&sourceId= */
export type ReturnSourceQuery = { type: ReturnKind; sourceId: string };

/** One line of the original invoice, with how many units can still be returned. */
export type ApiReturnSourceLine = {
  productId: string;
  productName: string;
  batchId: string;
  batchNumber: string;
  /** Units sold (customer) or received (supplier). */
  quantity: number;
  returned: number;
  maxQuantity: number;
  inStock: number;
  unitValue: number;
  unitCost?: number;
};

export type ApiReturnSource = {
  type: ReturnKind;
  sourceId: string;
  reference: string;
  partyId: string | null;
  partyName: string;
  /** Customer returns: money paid on the invoice that can still be refunded. */
  refundable?: number;
  /** Supplier returns: what the shop owes the supplier now. */
  payable?: number;
  lines: ApiReturnSourceLine[];
};

/** POST /api/returns — saved as Pending. The value is calculated by the API. */
export type ReturnInput = {
  type: ReturnKind;
  sourceId: string;
  items: { productId: string; batchId: string; quantity: number; condition?: ReturnCondition }[];
  reason: string;
  resolution: ReturnResolution;
  refundMethod?: RefundMethod;
};

/** POST /api/returns/:id/reject */
export type RejectReturnRequest = { id: string; reason: string };