
export type PaymentMethod = "Cash" | "Bank" | "Card" | "Credit";

export const paymentMethods: PaymentMethod[] = ["Cash", "Bank", "Card", "Credit"];

export type POSProduct = {
  id: string;
  name: string;
  sku: string;
  barcode: string;
  price: number;
  availableStock: number;
};

export type CartItem = {
  product: POSProduct;
  quantity: number;
};

export const posProducts: POSProduct[] = [
  {
    id: "1",
    name: "Crop Shield 500ml",
    sku: "AGR-1001",
    barcode: "89640001234",
    price: 1350,
    availableStock: 129,
  },
  {
    id: "2",
    name: "Green Max 1L",
    sku: "AGR-1002",
    barcode: "89640001235",
    price: 2100,
    availableStock: 44,
  },
  {
    id: "3",
    name: "NPK Gold 10kg",
    sku: "AGR-1004",
    barcode: "89640001236",
    price: 4600,
    availableStock: 85,
  },
  {
    id: "4",
    name: "Fungi Stop 250ml",
    sku: "AGR-1003",
    barcode: "89640001237",
    price: 980,
    availableStock: 12,
  },
];

export const initialCart: CartItem[] = [
  { product: posProducts[0], quantity: 2 },
  { product: posProducts[1], quantity: 1 },
  { product: posProducts[2], quantity: 1 },
];

export const posCustomers = [
  { id: "walk-in", name: "Walk-in customer" },
  { id: "customer-1", name: "Muhammad Ali" },
  { id: "customer-2", name: "Aslam Farm" },
  { id: "customer-3", name: "Raza Traders" },
];

export const formatPOSCurrency = (amount: number) =>
  `Rs. ${amount.toLocaleString("en-PK", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
