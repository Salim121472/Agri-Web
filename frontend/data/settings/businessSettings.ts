/*
 * Business settings (Module 24).
 * One saved settings record in the database (GET /api/settings) that other screens read: the public website
 * (contact, WhatsApp, stock display), receipts, invoice numbering,
 * product defaults, expiry alerts and online order delivery fees.
 * Only the Owner can open the settings page (settings.manage).
 */

/** How stock is shown on the public website (Module 20). */
export type PublicStockDisplay = "exact" | "approximate" | "status";

export const publicStockDisplayOptions: { value: PublicStockDisplay; label: string }[] = [
  { value: "status", label: "In stock / Out of stock only" },
  { value: "approximate", label: "Approximate (e.g. 10+ available)" },
  { value: "exact", label: "Exact quantity" },
];

export type BusinessSettings = {
  shopName: string;
  tagline: string;
  currency: "PKR";
  invoicePrefix: string;
  nextInvoiceNumber: number;
  address: string;
  phone: string;
  whatsapp: string;
  email: string;
  receiptFooter: string;
  website: string;
  facebookUrl: string;
  publicStockDisplay: PublicStockDisplay;
  businessHours: string;
  defaultLowStock: number;
  expiryAlertDays: number[];
  defaultTaxRate: number;
  /** Suggested delivery fee for online delivery orders. Staff can change it per order. */
  defaultDeliveryFee: number;
  logoUrl: string;
  /** Homepage banner picture. Empty = the leaf illustration. */
  heroImageUrl: string;
};

/** Shown until the saved settings arrive. No contact details, so nobody sees a wrong phone number or address. */
export const defaultBusinessSettings: BusinessSettings = {
  shopName: "Agribusiness",
  tagline: "Trusted agriculture medicines, fertilizers and crop solutions.",
  currency: "PKR",
  invoicePrefix: "INV",
  nextInvoiceNumber: 1,
  address: "",
  phone: "",
  whatsapp: "",
  email: "",
  receiptFooter: "Thank you for shopping with us.",
  website: "",
  facebookUrl: "",
  publicStockDisplay: "status",
  businessHours: "",
  defaultLowStock: 10,
  expiryAlertDays: [30, 60],
  defaultTaxRate: 0,
  defaultDeliveryFee: 300,
  logoUrl: "",
  heroImageUrl: "",
};

/** Largest expiry alert window: batches closer to expiry than this are "Expiring". */
export function getLongestExpiryWindow(settings: BusinessSettings) {
  return Math.max(...settings.expiryAlertDays);
}

/** Phone number in international format for wa.me links (0300… → 92300…). */
export function getWhatsAppNumber(settings: BusinessSettings) {
  const digits = settings.whatsapp.replace(/\D/g, "");
  return digits.startsWith("0") ? `92${digits.slice(1)}` : digits;
}

export function getWhatsAppLink(settings: BusinessSettings, message: string) {
  return `https://wa.me/${getWhatsAppNumber(settings)}?text=${encodeURIComponent(message)}`;
}

/** Text shown to customers for a product's stock, following the "public stock display" setting. */
export function getPublicStockLabel(available: number, lowStockLevel: number, display: PublicStockDisplay) {
  if (available <= 0) return "Out of stock";
  if (display === "exact") return `${available} available`;
  if (display === "approximate") {
    if (available <= lowStockLevel) return "Only a few left";
    return available >= 50 ? "50+ available" : available >= 10 ? "10+ available" : "In stock";
  }
  return available <= lowStockLevel ? "Low stock" : "In stock";
}