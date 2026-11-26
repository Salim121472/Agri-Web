import { createLocalStore } from "@/lib/localStore";

/*
 * Business settings (Module 24).
 * One saved settings record that other screens read: the public website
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

export const defaultBusinessSettings: BusinessSettings = {
  shopName: "Agribusiness",
  tagline: "Trusted agriculture medicines, fertilizers and crop solutions.",
  currency: "PKR",
  invoicePrefix: "INV",
  nextInvoiceNumber: 1049,
  address: "Main Bazaar, Gujar Khan, Punjab, Pakistan",
  phone: "0300 1234567",
  whatsapp: "0300 1234567",
  email: "info@agribusiness.pk",
  receiptFooter: "Thank you for shopping with us.",
  website: "",
  facebookUrl: "",
  publicStockDisplay: "status",
  businessHours: "Mon – Sat, 8:00 AM – 8:00 PM",
  defaultLowStock: 10,
  expiryAlertDays: [30, 60],
  defaultTaxRate: 0,
  defaultDeliveryFee: 300,
  logoUrl: "",
  heroImageUrl: "",
};

/** Fills in any missing fields so older saved settings still work. */
export function normalizeSettings(value: Partial<BusinessSettings> | null): BusinessSettings {
  const saved = value ?? {};

  return {
    ...defaultBusinessSettings,
    ...saved,
    expiryAlertDays:
      Array.isArray(saved.expiryAlertDays) && saved.expiryAlertDays.length > 0
        ? saved.expiryAlertDays
        : defaultBusinessSettings.expiryAlertDays,
    currency: "PKR",
  };
}

export const settingsStore = createLocalStore<Partial<BusinessSettings> | null>(
  "agribusiness-demo-business-settings-v2",
  null,
  (value) => typeof value === "object" && value !== null && !Array.isArray(value)
);

export function getBusinessSettings(): BusinessSettings {
  return normalizeSettings(settingsStore.load());
}

export function saveBusinessSettings(settings: BusinessSettings): void {
  settingsStore.save(settings);
}

/** Largest expiry alert window, used as the default for expiry notifications. */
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