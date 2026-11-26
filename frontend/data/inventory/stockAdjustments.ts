
import { productBatches } from "@/data/inventory/batches";

export type AdjustmentType =
  | "Damaged"
  | "Expired"
  | "Stock count correction"
  | "Other";

export type StockAdjustment = {
  id: string;
  reference: string;
  productId: string;
  batchId: string;
  type: AdjustmentType;
  quantityChange: number;
  previousBalance: number;
  resultingBalance: number;
  reason: string;
  recordedBy: string;
  createdAt: string;
};

export const ADJUSTMENTS_KEY =
  "agribusiness-stock-adjustments-v1";

export const adjustmentTypes: AdjustmentType[] = [
  "Damaged",
  "Expired",
  "Stock count correction",
  "Other",
];

export function getBatchBalance(
  batchId: string,
  adjustments: StockAdjustment[]
): number {
  const batch = productBatches.find(
    (item) => item.id === batchId
  );

  if (!batch) return 0;

  const changes = adjustments
    .filter((item) => item.batchId === batchId)
    .reduce(
      (total, item) => total + item.quantityChange,
      0
    );

  return batch.quantity + changes;
}

export function loadAdjustments(): StockAdjustment[] {
  try {
    const value = sessionStorage.getItem(ADJUSTMENTS_KEY);
    if (!value) return [];

    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed)
      ? (parsed as StockAdjustment[])
      : [];
  } catch {
    return [];
  }
}

export function saveAdjustments(
  adjustments: StockAdjustment[]
) {
  sessionStorage.setItem(
    ADJUSTMENTS_KEY,
    JSON.stringify(adjustments)
  );
}
