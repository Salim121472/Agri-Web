
export type InventoryMovementType =
  | "Purchase"
  | "Sale"
  | "Damaged"
  | "Customer return"
  | "Expired"
  | "Adjustment";

export type InventoryMovement = {
  id: string;
  date: string;
  reference: string;
  product: string;
  movement: InventoryMovementType;
  quantity: number;
  balance: number;
};

export const inventorySummary = [
  {
    id: "stock-value",
    title: "Total Stock Value",
    value: "Rs. 3.82M",
    description: "Current inventory value",
    icon: "value",
  },
  {
    id: "low-stock",
    title: "Low Stock",
    value: "19 products",
    description: "Products needing attention",
    icon: "lowStock",
  },
  {
    id: "expired",
    title: "Expired",
    value: "7 batches",
    description: "Expired medicine batches",
    icon: "expired",
  },
] as const;

export const inventoryMovements: InventoryMovement[] = [
  {
    id: "1",
    date: "07 Oct 2026",
    reference: "PUR-442",
    product: "Crop Shield",
    movement: "Purchase",
    quantity: 50,
    balance: 129,
  },
  {
    id: "2",
    date: "07 Oct 2026",
    reference: "INV-1042",
    product: "Crop Shield",
    movement: "Sale",
    quantity: -2,
    balance: 79,
  },
  {
    id: "3",
    date: "06 Oct 2026",
    reference: "ADJ-051",
    product: "Fungi Stop",
    movement: "Damaged",
    quantity: -3,
    balance: 12,
  },
  {
    id: "4",
    date: "05 Oct 2026",
    reference: "RET-087",
    product: "Green Max",
    movement: "Customer return",
    quantity: 1,
    balance: 44,
  },
];

export function formatInventoryQuantity(quantity: number) {
  return quantity > 0 ? `+${quantity}` : String(quantity);
}
