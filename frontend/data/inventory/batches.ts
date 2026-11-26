
export type BatchStatus = "Expiring" | "Safe" | "Expired";

export type ProductBatch = {
  id: string;
  batchNumber: string;
  product: string;
  supplier: string;
  quantity: number;
  expiryDate: string;
  remainingDays: number;
  status: BatchStatus;
};

export const productBatches: ProductBatch[] = [
  {
    id: "1",
    batchNumber: "B-2026-114",
    product: "Crop Shield 500ml",
    supplier: "ABC Agro",
    quantity: 20,
    expiryDate: "18 Nov 2026",
    remainingDays: 42,
    status: "Expiring",
  },
  {
    id: "2",
    batchNumber: "B-2026-119",
    product: "Crop Shield 500ml",
    supplier: "ABC Agro",
    quantity: 40,
    expiryDate: "15 Dec 2028",
    remainingDays: 799,
    status: "Safe",
  },
  {
    id: "3",
    batchNumber: "B-2026-088",
    product: "Fungi Stop 250ml",
    supplier: "FarmChem",
    quantity: 12,
    expiryDate: "25 Oct 2026",
    remainingDays: 18,
    status: "Expiring",
  },
  {
    id: "4",
    batchNumber: "B-2025-412",
    product: "Micro Zinc 1kg",
    supplier: "Nutrimax",
    quantity: 6,
    expiryDate: "10 Sep 2026",
    remainingDays: 0,
    status: "Expired",
  },
];
